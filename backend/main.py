"""
Zomato Social Watch — FastAPI application with APScheduler.
"""

import json
import logging
import os
import pathlib
import re
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from threading import Lock
from typing import Any

from google import genai
from google.genai import types
from apscheduler.schedulers.background import BackgroundScheduler
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import case, func, or_, text
from sqlalchemy.orm import Session

from actions import (
    fire_pattern_alert,
    log_to_sheets,
    send_chatbot_slack,
    send_slack_alert,
)
import classifier as classifier_module
from classifier import classify_post
from database import SessionLocal, get_db, init_db
from models import ClassifiedPost, PatternAlert, RawPost
from scrapers import (
    scrape_appstore,
    scrape_google_news,
    scrape_playstore,
    scrape_quora,
    scrape_reddit,
    scrape_rss,
    scrape_youtube,
)

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)-8s %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Global state  (guarded by _lock for the mutable parts)
# ---------------------------------------------------------------------------

_lock = Lock()
_last_scrape_time: datetime | None = None
_classifier_running = False  # prevents concurrent manual+scheduler classification

_SCRAPER_NAMES = ["reddit", "google_news", "rss", "playstore", "appstore", "youtube", "quora"]
_scraper_last_run: dict[str, datetime | None]  = {n: None for n in _SCRAPER_NAMES}
_scraper_last_count: dict[str, int] = {n: 0 for n in _SCRAPER_NAMES}

# ---------------------------------------------------------------------------
# Pattern-detection config
# ---------------------------------------------------------------------------

# Minimum posts within the window to open a PatternAlert
_PATTERN_THRESHOLDS: dict[str, int] = {
    "food_safety":      2,
    "app_crisis":       3,
    "agent_misconduct": 2,
    "viral_negative":   3,
    "partner_conflict": 3,
    "regulatory":       2,
    "competitor":       5,
    "positive_pr":      999,   # don't open alerts for positive spikes
    "noise":            999,
}
_PATTERN_WINDOW_HOURS = 2
_PATTERN_ESCALATION_COUNT = 5   # post_count >= this → threshold_exceeded = True

# ---------------------------------------------------------------------------
# APScheduler
# ---------------------------------------------------------------------------

scheduler = BackgroundScheduler(timezone="Asia/Kolkata")

# ---------------------------------------------------------------------------
# Background task helpers
# ---------------------------------------------------------------------------

def _ingest_one_post(db: Session, post_data: dict) -> tuple[bool, bool, bool]:
    """
    Insert a single scraped raw post (no classification).
    Returns (is_new, False, False) — classification is a separate phase.
    Uses a SQLAlchemy savepoint so a failure on one post never aborts the batch.
    """
    source    = post_data.get("source", "")
    source_id = post_data.get("source_id", "")

    with db.begin_nested():
        exists = db.query(
            db.query(RawPost)
            .filter(RawPost.source == source, RawPost.source_id == source_id)
            .exists()
        ).scalar()
        if exists:
            return False, False, False

        raw_post = RawPost(**post_data)
        db.add(raw_post)
        db.flush()

    return True, False, False


def _classify_one_post(db: Session, raw_post: RawPost) -> tuple[bool, bool]:
    """
    Classify a single raw post, fire actions if warranted.
    Returns (is_classified, is_escalated).
    On quota exhaustion classify_post() returns None — we leave is_classified=False
    so the post is retried in the next scrape cycle.
    """
    with db.begin_nested():
        clf_data = classify_post(raw_post)
        if clf_data is None:
            return False, False  # quota exhausted — post stays unclassified

        raw_post.is_classified = True
        cp = ClassifiedPost(**clf_data)
        db.add(cp)
        db.flush()

        fired: list[str] = []
        escalated = False

        if cp.escalation_score >= 8.0:
            if send_slack_alert(cp):
                cp.slack_alerted = True
                fired.append("slack_alert")
                escalated = True

        if cp.escalation_score >= 6.0:
            if log_to_sheets(cp, raw_post):
                cp.sheets_logged = True
                fired.append("sheets_log")

        if fired:
            cp.actions_fired = fired

    return True, escalated


# ---------------------------------------------------------------------------
# Background task: scrape_and_classify  (every 5 minutes)
# ---------------------------------------------------------------------------

_RT_SCRAPERS: list[tuple[str, Any]] = [
    ("reddit",      scrape_reddit),
    ("google_news", scrape_google_news),
    ("rss",         scrape_rss),
    ("playstore",   scrape_playstore),
    ("appstore",    scrape_appstore),
    ("youtube",     scrape_youtube),
]


def scrape_and_classify() -> None:
    global _last_scrape_time

    total_scraped = total_new = total_classified = total_escalated = 0
    db = SessionLocal()

    try:
        # ── Phase 1: scrape all sources, store raw posts ─────────────────────
        for name, scraper_fn in _RT_SCRAPERS:
            try:
                results = scraper_fn()
            except Exception as exc:
                logger.error("Scraper '%s' raised: %s", name, exc)
                results = []

            for post_data in results:
                try:
                    is_new, _, _ = _ingest_one_post(db, post_data)
                    total_scraped += 1
                    total_new     += is_new
                except Exception as exc:
                    logger.error("Ingest error (%s): %s", name, exc)

            db.commit()

            with _lock:
                _scraper_last_run[name]   = datetime.now(timezone.utc)
                _scraper_last_count[name] = len(results)

        with _lock:
            _last_scrape_time = datetime.now(timezone.utc)

        db.commit()

        logger.info(
            "Scrape cycle done — scraped: %d  new: %d  (classification is manual)",
            total_scraped, total_new,
        )

    except Exception as exc:
        logger.exception("scrape_and_classify failed: %s", exc)
        db.rollback()
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Background task: pattern_detection  (every 5 minutes)
# ---------------------------------------------------------------------------

def pattern_detection() -> None:
    db = SessionLocal()
    window_start = datetime.now(timezone.utc) - timedelta(hours=_PATTERN_WINDOW_HOURS)

    try:
        # Count (category, location_final) pairs that exceed per-category thresholds
        rows = (
            db.query(
                ClassifiedPost.category,
                ClassifiedPost.location_final,
                func.count(ClassifiedPost.id).label("cnt"),
            )
            .filter(
                ClassifiedPost.classified_at >= window_start,
                ClassifiedPost.is_noise == False,
                ClassifiedPost.location_final.isnot(None),
            )
            .group_by(ClassifiedPost.category, ClassifiedPost.location_final)
            .all()
        )

        for row in rows:
            threshold = _PATTERN_THRESHOLDS.get(row.category, 999)
            if row.cnt < threshold:
                continue

            # Skip if an unresolved alert already exists for this pair
            existing = (
                db.query(PatternAlert)
                .filter(
                    PatternAlert.category == row.category,
                    PatternAlert.location == row.location_final,
                    PatternAlert.resolved_at.is_(None),
                )
                .first()
            )
            if existing:
                existing.post_count = row.cnt
                existing.threshold_exceeded = row.cnt >= _PATTERN_ESCALATION_COUNT
                continue

            # Fetch sample raw posts for the Slack message
            sample_posts = (
                db.query(RawPost)
                .join(ClassifiedPost, ClassifiedPost.raw_post_id == RawPost.id)
                .filter(
                    ClassifiedPost.category == row.category,
                    ClassifiedPost.location_final == row.location_final,
                    ClassifiedPost.classified_at >= window_start,
                )
                .limit(5)
                .all()
            )
            sample_ids = [p.id for p in sample_posts]

            alert = PatternAlert(
                category=row.category,
                location=row.location_final,
                post_count=row.cnt,
                threshold_exceeded=row.cnt >= _PATTERN_ESCALATION_COUNT,
                sample_post_ids=sample_ids,
                created_at=datetime.now(timezone.utc),
            )
            db.add(alert)
            db.flush()

            ok = fire_pattern_alert(alert, sample_posts)
            if ok:
                alert.slack_alerted = True

        db.commit()

    except Exception as exc:
        logger.exception("pattern_detection failed: %s", exc)
        db.rollback()
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Background task: quora scraper  (daily at 06:00 IST)
# ---------------------------------------------------------------------------

def quora_job() -> None:
    db = SessionLocal()
    try:
        results = scrape_quora()
        new_count = 0
        for post_data in results:
            try:
                is_new, _, _ = _ingest_one_post(db, post_data)
                new_count += is_new
            except Exception as exc:
                logger.error("Quora ingest error: %s", exc)
        db.commit()

        with _lock:
            _scraper_last_run["quora"]   = datetime.now(timezone.utc)
            _scraper_last_count["quora"] = len(results)

        logger.info("Quora job done — fetched %d, new: %d", len(results), new_count)

    except Exception as exc:
        logger.exception("quora_job failed: %s", exc)
        db.rollback()
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Lifespan
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    logger.info(
        "Zomato Social Watch starting — time: %s  DB: %s",
        datetime.now(timezone.utc).isoformat(),
        os.getenv("DATABASE_URL", "sqlite:///./data/social_watch.db"),
    )

    scheduler.add_job(scrape_and_classify, "interval", minutes=5,  id="scrape_classify")
    scheduler.add_job(pattern_detection,   "interval", minutes=5,  id="pattern_detect")
    scheduler.add_job(quora_job,           "cron",     hour=6, minute=0, id="quora_daily",
                      timezone="Asia/Kolkata")
    scheduler.start()
    logger.info("Scheduler started — %d jobs registered", len(scheduler.get_jobs()))

    yield

    scheduler.shutdown(wait=False)
    logger.info("Scheduler shut down")


# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------

app = FastAPI(
    title="Zomato Social Watch",
    description="Real-time social media listening and crisis detection API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Pydantic request/response models
# ---------------------------------------------------------------------------

class ChatRequest(BaseModel):
    message: str
    database: str = "classified"
    history: list = []


class SlackSendRequest(BaseModel):
    message: str
    target: str


# ---------------------------------------------------------------------------
# Serialization helpers
# ---------------------------------------------------------------------------

def _dt(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()


def _raw_dict(rp: RawPost) -> dict:
    return {
        "id":               rp.id,
        "source":           rp.source,
        "source_id":        rp.source_id,
        "content":          rp.content,
        "author":           rp.author,
        "url":              rp.url,
        "engagement_count": rp.engagement_count,
        "scraped_at":       _dt(rp.scraped_at),
        "published_at":     _dt(rp.published_at),
        "is_classified":    rp.is_classified,
        "is_spam":          rp.is_spam,
        "raw_metadata":     rp.raw_metadata,
    }


def _cp_dict(cp: ClassifiedPost) -> dict:
    return {
        "id":               cp.id,
        "raw_post_id":      cp.raw_post_id,
        "category":         cp.category,
        "escalation_score": cp.escalation_score,
        "severity_score":   cp.severity_score,
        "reach_score":      cp.reach_score,
        "recency_score":    cp.recency_score,
        "category_weight":  cp.category_weight,
        "is_noise":         cp.is_noise,
        "noise_reason":     cp.noise_reason,
        "location_explicit":cp.location_explicit,
        "location_inferred":cp.location_inferred,
        "location_final":   cp.location_final,
        "author_type":      cp.author_type,
        "gemini_reasoning": cp.gemini_reasoning,
        "suggested_action": cp.suggested_action,
        "pattern_flag":     cp.pattern_flag,
        "slack_alerted":    cp.slack_alerted,
        "sheets_logged":    cp.sheets_logged,
        "classified_at":    _dt(cp.classified_at),
        "actions_fired":    cp.actions_fired,
    }


def _alert_dict(a: PatternAlert) -> dict:
    return {
        "id":                 a.id,
        "category":           a.category,
        "location":           a.location,
        "post_count":         a.post_count,
        "threshold_exceeded": a.threshold_exceeded,
        "sample_post_ids":    a.sample_post_ids,
        "created_at":         _dt(a.created_at),
        "resolved_at":        _dt(a.resolved_at),
        "slack_alerted":      a.slack_alerted,
    }


# ---------------------------------------------------------------------------
# GET /health
# ---------------------------------------------------------------------------

@app.get("/health")
def health(db: Session = Depends(get_db)):
    with _lock:
        last_scrape = _last_scrape_time
    count = db.query(func.count(RawPost.id)).scalar() or 0
    return {
        "status":      "ok",
        "last_scrape": _dt(last_scrape),
        "post_count":  count,
    }


# ---------------------------------------------------------------------------
# GET /posts/classified
# ---------------------------------------------------------------------------

@app.get("/posts/classified")
def get_classified_posts(
    category:  str   | None = Query(None),
    location:  str   | None = Query(None),
    min_score: float | None = Query(None),
    max_score: float | None = Query(None),
    source:    str   | None = Query(None),
    limit:  int = Query(50,  ge=1, le=500),
    offset: int = Query(0,   ge=0),
    db: Session = Depends(get_db),
):
    q = (
        db.query(ClassifiedPost, RawPost)
        .join(RawPost, ClassifiedPost.raw_post_id == RawPost.id)
    )
    if category:
        q = q.filter(ClassifiedPost.category == category)
    if location:
        q = q.filter(ClassifiedPost.location_final.ilike(f"%{location}%"))
    if min_score is not None:
        q = q.filter(ClassifiedPost.escalation_score >= min_score)
    if max_score is not None:
        q = q.filter(ClassifiedPost.escalation_score <= max_score)
    if source:
        q = q.filter(RawPost.source == source)

    total = q.count()
    rows  = (
        q.order_by(ClassifiedPost.escalation_score.desc(), ClassifiedPost.classified_at.desc())
         .offset(offset).limit(limit).all()
    )

    return {
        "total":  total,
        "limit":  limit,
        "offset": offset,
        "items":  [{**_cp_dict(cp), "raw_post": _raw_dict(rp)} for cp, rp in rows],
    }


# ---------------------------------------------------------------------------
# GET /posts/raw
# ---------------------------------------------------------------------------

@app.get("/posts/raw")
def get_raw_posts(
    source:     str  | None = Query(None),
    show_noise: bool        = Query(True),
    limit:  int = Query(50, ge=1, le=500),
    offset: int = Query(0,  ge=0),
    db: Session = Depends(get_db),
):
    q = db.query(RawPost).outerjoin(
        ClassifiedPost, ClassifiedPost.raw_post_id == RawPost.id
    )
    if source:
        q = q.filter(RawPost.source == source)
    if not show_noise:
        q = q.filter(
            RawPost.is_spam == False,
            or_(ClassifiedPost.id.is_(None), ClassifiedPost.is_noise == False),
        )

    total = q.count()
    rows  = (
        q.order_by(RawPost.scraped_at.desc())
         .offset(offset).limit(limit).all()
    )

    def _enrich(rp: RawPost) -> dict:
        d = _raw_dict(rp)
        if rp.classified_post:
            d["classification"] = _cp_dict(rp.classified_post)
        return d

    return {
        "total":  total,
        "limit":  limit,
        "offset": offset,
        "items":  [_enrich(rp) for rp in rows],
    }


# ---------------------------------------------------------------------------
# POST /posts/raw/{post_id}/escalate  — manual escalation without Gemini
# ---------------------------------------------------------------------------

@app.post("/posts/raw/{post_id}/escalate")
def escalate_raw_post(post_id: str, db: Session = Depends(get_db)):
    raw_post = db.query(RawPost).filter(RawPost.id == post_id).first()
    if not raw_post:
        raise HTTPException(status_code=404, detail="Post not found")
    if raw_post.is_classified:
        raise HTTPException(status_code=409, detail="Post is already classified")

    cp = ClassifiedPost(
        id=str(uuid.uuid4()),
        raw_post_id=raw_post.id,
        category="viral_negative",
        escalation_score=8.5,
        severity_score=8.0,
        reach_score=7.0,
        recency_score=8.5,
        category_weight=7.0,
        is_noise=False,
        noise_reason=None,
        location_explicit=None,
        location_inferred=None,
        location_final=None,
        author_type="unknown",
        gemini_reasoning="Manually escalated by operator — AI classification bypassed.",
        suggested_action="Operator-flagged post. Review urgently and determine appropriate response.",
        pattern_flag=False,
        slack_alerted=False,
        sheets_logged=False,
        classified_at=datetime.now(timezone.utc),
        actions_fired=[],
    )
    raw_post.is_classified = True
    db.add(cp)
    db.commit()
    db.refresh(cp)

    fired: list[str] = []
    if send_slack_alert(cp):
        cp.slack_alerted = True
        fired.append("slack_alert")
    if log_to_sheets(cp, raw_post):
        cp.sheets_logged = True
        fired.append("sheets_log")
    if fired:
        cp.actions_fired = fired
        db.commit()

    return {"status": "escalated", "classified_post_id": cp.id, "actions_fired": fired}


# ---------------------------------------------------------------------------
# GET /stats
# ---------------------------------------------------------------------------

@app.get("/stats")
def get_stats(db: Session = Depends(get_db)):
    today_start = datetime.now(timezone.utc).replace(
        hour=0, minute=0, second=0, microsecond=0
    )

    total_scraped_today = (
        db.query(func.count(RawPost.id))
        .filter(RawPost.scraped_at >= today_start)
        .scalar() or 0
    )
    total_classified_today = (
        db.query(func.count(ClassifiedPost.id))
        .filter(ClassifiedPost.classified_at >= today_start)
        .scalar() or 0
    )
    total_escalated_today = (
        db.query(func.count(ClassifiedPost.id))
        .filter(
            ClassifiedPost.classified_at >= today_start,
            ClassifiedPost.escalation_score >= 8.0,
        )
        .scalar() or 0
    )
    noise_count = (
        db.query(func.count(ClassifiedPost.id))
        .filter(ClassifiedPost.classified_at >= today_start, ClassifiedPost.is_noise == True)
        .scalar() or 0
    )
    noise_rate = round(noise_count / total_classified_today * 100, 1) if total_classified_today else 0.0

    # Top source by raw post count today
    top_source_row = (
        db.query(RawPost.source, func.count(RawPost.id).label("cnt"))
        .filter(RawPost.scraped_at >= today_start)
        .group_by(RawPost.source)
        .order_by(func.count(RawPost.id).desc())
        .first()
    )
    top_source = top_source_row.source if top_source_row else None

    # Top city by classified post count today
    top_city_row = (
        db.query(ClassifiedPost.location_final, func.count(ClassifiedPost.id).label("cnt"))
        .filter(
            ClassifiedPost.classified_at >= today_start,
            ClassifiedPost.location_final.isnot(None),
            ClassifiedPost.is_noise == False,
        )
        .group_by(ClassifiedPost.location_final)
        .order_by(func.count(ClassifiedPost.id).desc())
        .first()
    )
    top_city = top_city_row.location_final if top_city_row else None

    # Top category (excluding noise)
    top_cat_row = (
        db.query(ClassifiedPost.category, func.count(ClassifiedPost.id).label("cnt"))
        .filter(
            ClassifiedPost.classified_at >= today_start,
            ClassifiedPost.is_noise == False,
        )
        .group_by(ClassifiedPost.category)
        .order_by(func.count(ClassifiedPost.id).desc())
        .first()
    )
    top_category = top_cat_row.category if top_cat_row else None

    avg_score_today = (
        db.query(func.avg(ClassifiedPost.escalation_score))
        .filter(ClassifiedPost.classified_at >= today_start, ClassifiedPost.is_noise == False)
        .scalar()
    )
    avg_score_today = round(float(avg_score_today), 2) if avg_score_today else 0.0

    # posts_by_category
    by_cat = (
        db.query(ClassifiedPost.category, func.count(ClassifiedPost.id))
        .filter(ClassifiedPost.classified_at >= today_start)
        .group_by(ClassifiedPost.category)
        .all()
    )
    posts_by_category = {r[0]: r[1] for r in by_cat}

    # posts_by_source
    by_src = (
        db.query(RawPost.source, func.count(RawPost.id))
        .filter(RawPost.scraped_at >= today_start)
        .group_by(RawPost.source)
        .all()
    )
    posts_by_source = {r[0]: r[1] for r in by_src}

    # posts_by_city
    by_city = (
        db.query(ClassifiedPost.location_final, func.count(ClassifiedPost.id))
        .filter(
            ClassifiedPost.classified_at >= today_start,
            ClassifiedPost.location_final.isnot(None),
        )
        .group_by(ClassifiedPost.location_final)
        .all()
    )
    posts_by_city = {r[0]: r[1] for r in by_city}

    # Hourly volume (last 24 h) — SQLite strftime
    hourly_raw = db.execute(
        text("""
            SELECT CAST(strftime('%H', scraped_at) AS INTEGER) as hr,
                   COUNT(*) as cnt
            FROM raw_posts
            WHERE scraped_at >= :start
            GROUP BY hr
            ORDER BY hr
        """),
        {"start": today_start.isoformat()},
    ).fetchall()
    hourly_dict = {row.hr: row.cnt for row in hourly_raw}
    hourly_volume = [{"hour": h, "count": hourly_dict.get(h, 0)} for h in range(24)]

    return {
        "total_scraped_today":     total_scraped_today,
        "total_classified_today":  total_classified_today,
        "total_escalated_today":   total_escalated_today,
        "noise_rate":              noise_rate,
        "top_source":              top_source,
        "top_city":                top_city,
        "top_category":            top_category,
        "avg_score_today":         avg_score_today,
        "posts_by_category":       posts_by_category,
        "posts_by_source":         posts_by_source,
        "posts_by_city":           posts_by_city,
        "hourly_volume":           hourly_volume,
    }


# ---------------------------------------------------------------------------
# GET /patterns  |  POST /patterns/{id}/resolve
# ---------------------------------------------------------------------------

@app.get("/patterns")
def get_patterns(db: Session = Depends(get_db)):
    alerts = (
        db.query(PatternAlert)
        .filter(PatternAlert.resolved_at.is_(None))
        .order_by(PatternAlert.created_at.desc())
        .all()
    )
    return {"items": [_alert_dict(a) for a in alerts]}


@app.post("/patterns/{alert_id}/resolve")
def resolve_pattern(alert_id: str, db: Session = Depends(get_db)):
    alert = db.query(PatternAlert).filter(PatternAlert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Pattern alert not found")
    alert.resolved_at = datetime.now(timezone.utc)
    db.commit()
    return {"success": True, "resolved_at": _dt(alert.resolved_at)}


# ---------------------------------------------------------------------------
# POST /chat  — Gemini Text-to-SQL chatbot
# ---------------------------------------------------------------------------

_DB_SCHEMA = """
TABLE raw_posts:
  id TEXT PK, source TEXT, source_id TEXT, content TEXT, author TEXT,
  url TEXT, engagement_count INTEGER, scraped_at DATETIME (UTC),
  published_at DATETIME, is_classified BOOLEAN, is_spam BOOLEAN,
  raw_metadata JSON
  source values: reddit | google_news | rss | playstore | appstore | youtube | quora

TABLE classified_posts:
  id TEXT PK, raw_post_id TEXT FK→raw_posts.id,
  category TEXT, escalation_score REAL, severity_score REAL,
  reach_score REAL, recency_score REAL, category_weight REAL,
  is_noise BOOLEAN, noise_reason TEXT,
  location_explicit TEXT, location_inferred TEXT, location_final TEXT,
  author_type TEXT, gemini_reasoning TEXT, suggested_action TEXT,
  pattern_flag BOOLEAN, slack_alerted BOOLEAN, sheets_logged BOOLEAN,
  classified_at DATETIME (UTC), actions_fired JSON
  category values: food_safety | app_crisis | agent_misconduct | viral_negative |
                   partner_conflict | regulatory | competitor | positive_pr | noise
  author_type values: consumer | restaurant_partner | journalist | influencer | unknown
  escalation_score formula: (reach×0.25)+(severity×0.40)+(recency×0.20)+(weight×0.15)
  escalation >= 8 → high priority alert

TABLE pattern_alerts:
  id TEXT PK, category TEXT, location TEXT, post_count INTEGER,
  threshold_exceeded BOOLEAN, sample_post_ids JSON,
  created_at DATETIME, resolved_at DATETIME (NULL if still active),
  slack_alerted BOOLEAN
"""

_CHAT_SYSTEM = f"""You are a data analyst assistant for Zomato's social media crisis-monitoring system.

DATABASE SCHEMA (SQLite):
{_DB_SCHEMA}

DENOISING RULES:
- is_noise=1 posts are low-value. Exclude them from analysis unless explicitly asked.
- escalation_score >= 8 is a critical alert; >= 6 is high priority.
- Category weights: food_safety=10, app_crisis=9, agent_misconduct=7, viral_negative=7,
  partner_conflict=6, regulatory=6, competitor=5, positive_pr=3, noise=0.

INTENT DETECTION — decide which of these three intents applies, then respond with ONLY valid JSON:

1. User wants data from the database:
   {{"intent": "sql", "query": "<SQLite SELECT statement>"}}

2. User wants to send a message to a Slack channel (phrases like "send to", "post to",
   "notify", "alert", "message the"):
   {{"intent": "slack", "message": "<the message to send>", "target": "<channel name>"}}

3. User asks a general/conceptual question, greeting, or anything that does not need a DB query:
   {{"intent": "text", "response": "<your answer>"}}

RULES:
- SQL must be SELECT only. No INSERT/UPDATE/DELETE/DROP.
- Use SQLite syntax. Dates are stored as ISO strings — use datetime() and strftime().
- Never invent data; only query what the schema describes.
- For "send to slack" intent, extract the exact message the user wants sent.
- Greetings ("hi", "hello", "thanks") → always use intent="text" with a friendly one-liner.
- Return ONLY the JSON object — no markdown, no explanation outside the JSON.
"""

_SUMMARISE_SYSTEM = """You are a concise analyst summarising database query results for a Zomato social monitoring dashboard.
Given the user's original question, the SQL query that was run, and the results, write a clear 2–4 sentence answer.
Do not mention SQL syntax. Focus on business insights. Be direct."""

_FENCE_RE    = re.compile(r"^```[a-zA-Z]*\n?|\n?```$", re.MULTILINE)
_JSON_OBJ_RE = re.compile(r"\{.*\}", re.DOTALL)
_SAFE_SQL_RE = re.compile(r"\b(INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|ATTACH|PRAGMA)\b", re.IGNORECASE)


def _extract_intent(raw: str) -> dict:
    """Try several strategies to get a JSON intent dict from a Gemini response."""
    cleaned = _FENCE_RE.sub("", raw).strip()

    # Direct parse
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass

    # Gemini may have wrapped JSON in prose — find the first {...} blob
    m = _JSON_OBJ_RE.search(cleaned)
    if m:
        try:
            return json.loads(m.group())
        except json.JSONDecodeError:
            pass

    # Fallback: treat the whole response as a plain text answer
    return {"intent": "text", "response": cleaned or raw}


def _gemini_api_keys() -> list[str]:
    return [k for k in [
        os.getenv("GEMINI_API_KEY", ""),
        os.getenv("GEMINI_API_KEY_BACKUP", ""),
    ] if k]


def _call_gemini(system: str, user: str, history: list | None = None) -> str:
    keys = _gemini_api_keys()
    if not keys:
        raise RuntimeError("No GEMINI_API_KEY configured")

    config = types.GenerateContentConfig(system_instruction=system, temperature=0.1)

    last_exc: Exception | None = None
    for idx, api_key in enumerate(keys):
        try:
            client = genai.Client(api_key=api_key)
            if history:
                contents: list = []
                for turn in history:
                    role = "user" if turn.get("role") == "user" else "model"
                    contents.append(
                        types.Content(role=role, parts=[types.Part(text=turn.get("content", ""))])
                    )
                contents.append(types.Content(role="user", parts=[types.Part(text=user)]))
                response = client.models.generate_content(
                    model="gemini-2.5-flash", contents=contents, config=config
                )
            else:
                response = client.models.generate_content(
                    model="gemini-2.5-flash", contents=user, config=config
                )
            if idx > 0:
                logger.info("Gemini backup key (#%d) used for chat", idx + 1)
            return response.text.strip()

        except Exception as exc:
            err_str = str(exc)
            if "429" in err_str or "RESOURCE_EXHAUSTED" in err_str.upper():
                if idx + 1 < len(keys):
                    logger.warning("Gemini key #%d quota hit — trying backup...", idx + 1)
                    last_exc = exc
                    continue
            raise  # non-quota error or last key failed — bubble up

    raise last_exc or RuntimeError("All Gemini keys exhausted")


def _run_sql(db: Session, sql: str) -> list[dict]:
    """Execute a validated SELECT query and return rows as dicts."""
    sql = sql.strip().rstrip(";")
    if not sql.upper().startswith("SELECT"):
        raise ValueError("Only SELECT queries are allowed")
    if _SAFE_SQL_RE.search(sql):
        raise ValueError("Query contains disallowed SQL keywords")

    result = db.execute(text(sql))
    keys   = list(result.keys())
    return [dict(zip(keys, row)) for row in result.fetchall()]


@app.post("/chat")
def chat(req: ChatRequest, db: Session = Depends(get_db)):
    if not os.getenv("GEMINI_API_KEY"):
        raise HTTPException(status_code=503, detail="GEMINI_API_KEY not configured")

    try:
        raw = _call_gemini(_CHAT_SYSTEM, req.message, req.history)
        intent_data: dict = _extract_intent(raw)
    except Exception as exc:
        logger.error("Chat Gemini call failed: %s", exc)
        return {"type": "response", "message": "Gemini is unavailable right now. Please try again."}

    intent = intent_data.get("intent", "text")

    # ── Slack send intent ───────────────────────────────────────────────────
    if intent == "slack":
        return {
            "type":    "slack_preview",
            "message": intent_data.get("message", req.message),
            "target":  intent_data.get("target", "main"),
        }

    # ── Plain text response ─────────────────────────────────────────────────
    if intent == "text":
        return {"type": "response", "message": intent_data.get("response", "")}

    # ── SQL query intent ────────────────────────────────────────────────────
    sql = intent_data.get("query", "")
    try:
        rows = _run_sql(db, sql)
    except Exception as exc:
        logger.error("SQL execution error: %s | query: %s", exc, sql)
        return {
            "type":    "response",
            "message": f"Query failed: {exc}",
            "sql":     sql,
        }

    # Summarise results in natural language
    result_preview = json.dumps(rows[:20], default=str, indent=2)
    summary_prompt = (
        f"User question: {req.message}\n\n"
        f"SQL executed: {sql}\n\n"
        f"Results ({len(rows)} rows, showing first 20):\n{result_preview}"
    )
    try:
        summary = _call_gemini(_SUMMARISE_SYSTEM, summary_prompt)
    except Exception:
        summary = f"{len(rows)} results returned."

    return {
        "type":    "response",
        "message": summary,
        "sql":     sql,
        "data":    rows[:100],
        "total":   len(rows),
    }


# ---------------------------------------------------------------------------
# POST /slack/send
# ---------------------------------------------------------------------------

@app.post("/slack/send")
def slack_send(req: SlackSendRequest):
    result = send_chatbot_slack(req.message, req.target, preview=False)
    return result


# ---------------------------------------------------------------------------
# GET /scrapers/status  |  POST /scrapers/{name}/run
# ---------------------------------------------------------------------------

_SCRAPER_MAP: dict[str, Any] = {
    "reddit":      scrape_reddit,
    "google_news": scrape_google_news,
    "rss":         scrape_rss,
    "playstore":   scrape_playstore,
    "appstore":    scrape_appstore,
    "youtube":     scrape_youtube,
    "quora":       scrape_quora,
}


@app.get("/scrapers/status")
def scrapers_status():
    with _lock:
        return {
            name: {
                "last_run":   _dt(_scraper_last_run[name]),
                "post_count": _scraper_last_count[name],
            }
            for name in _SCRAPER_NAMES
        }


@app.post("/scrapers/{name}/run")
def run_scraper(name: str, db: Session = Depends(get_db)):
    fn = _SCRAPER_MAP.get(name)
    if not fn:
        raise HTTPException(status_code=404, detail=f"Unknown scraper: {name!r}")

    try:
        results = fn()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    new_count = 0
    for post_data in results:
        try:
            is_new, _, _ = _ingest_one_post(db, post_data)
            new_count += is_new
        except Exception as exc:
            logger.error("Manual run ingest error (%s): %s", name, exc)

    db.commit()

    with _lock:
        _scraper_last_run[name]   = datetime.now(timezone.utc)
        _scraper_last_count[name] = len(results)

    return {"scraper": name, "fetched": len(results), "new_posts": new_count}


# ---------------------------------------------------------------------------
# POST /scrapers/run-all  — run every scraper (scrape only, no Gemini)
# ---------------------------------------------------------------------------

@app.post("/scrapers/run-all")
def run_all_scrapers(db: Session = Depends(get_db)):
    global _last_scrape_time
    totals: dict[str, dict] = {}

    for name, fn in _RT_SCRAPERS + [("quora", scrape_quora)]:
        try:
            results = fn()
        except Exception as exc:
            logger.error("run-all: scraper '%s' raised: %s", name, exc)
            totals[name] = {"fetched": 0, "new_posts": 0, "error": str(exc)}
            continue

        new_count = 0
        for post_data in results:
            try:
                is_new, _, _ = _ingest_one_post(db, post_data)
                new_count += is_new
            except Exception as exc:
                logger.error("run-all ingest error (%s): %s", name, exc)

        db.commit()
        with _lock:
            _scraper_last_run[name]   = datetime.now(timezone.utc)
            _scraper_last_count[name] = len(results)

        totals[name] = {"fetched": len(results), "new_posts": new_count}

    with _lock:
        _last_scrape_time = datetime.now(timezone.utc)

    total_new = sum(v.get("new_posts", 0) for v in totals.values())
    return {"scrapers": totals, "total_new_posts": total_new}


# ---------------------------------------------------------------------------
# POST /classifier/run  — classify up to `limit` unclassified posts
# ---------------------------------------------------------------------------

@app.post("/classifier/run")
def run_classifier(limit: int = Query(default=50, ge=1, le=500), db: Session = Depends(get_db)):
    global _classifier_running

    with _lock:
        if _classifier_running:
            raise HTTPException(status_code=409, detail="Classifier already running")
        _classifier_running = True

    classified = escalated = quota_hit = 0
    try:
        unclassified = (
            db.query(RawPost)
            .filter(RawPost.is_classified == False, RawPost.is_spam == False)
            .order_by(
                case(
                    (RawPost.source == "playstore",   1),
                    (RawPost.source == "reddit",      2),
                    (RawPost.source == "google_news", 3),
                    (RawPost.source == "rss",         4),
                    (RawPost.source == "appstore",    5),
                    else_=6,
                )
            )
            .limit(limit)
            .all()
        )

        for raw_post in unclassified:
            try:
                is_clf, is_esc = _classify_one_post(db, raw_post)
                if is_clf:
                    classified += 1
                    escalated  += is_esc
                else:
                    quota_hit += 1
                    break  # quota exhausted — stop this batch
            except Exception as exc:
                logger.error("classifier/run error for %s: %s", raw_post.id, exc)

        db.commit()
        logger.info("classifier/run done — classified: %d  escalated: %d  quota_hit: %d",
                    classified, escalated, quota_hit)

    finally:
        with _lock:
            _classifier_running = False

    return {
        "classified":  classified,
        "escalated":   escalated,
        "quota_hit":   quota_hit > 0,
        "remaining":   db.query(func.count(RawPost.id))
                         .filter(RawPost.is_classified == False, RawPost.is_spam == False)
                         .scalar() or 0,
    }


# ---------------------------------------------------------------------------
# GET /scheduler/status  |  POST /scheduler/pause  |  POST /scheduler/resume
# ---------------------------------------------------------------------------

@app.get("/scheduler/status")
def scheduler_status_endpoint():
    running = scheduler.running and not scheduler.state == 2  # state 2 = paused
    return {"running": scheduler.running, "paused": scheduler.state == 2}


@app.post("/scheduler/pause")
def pause_scheduler():
    if scheduler.state == 2:
        return {"status": "already_paused"}
    scheduler.pause()
    return {"status": "paused"}


@app.post("/scheduler/resume")
def resume_scheduler():
    if scheduler.state == 1:
        return {"status": "already_running"}
    scheduler.resume()
    return {"status": "running"}


# ---------------------------------------------------------------------------
# GET /classifier/status
# ---------------------------------------------------------------------------

@app.get("/classifier/status")
def classifier_status(db: Session = Depends(get_db)):
    today_start = datetime.now(timezone.utc).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    unclassified_count = (
        db.query(func.count(RawPost.id))
        .filter(RawPost.is_classified == False, RawPost.is_spam == False)
        .scalar() or 0
    )
    classified_today = (
        db.query(func.count(ClassifiedPost.id))
        .filter(ClassifiedPost.classified_at >= today_start)
        .scalar() or 0
    )
    return {
        "unclassified_count":         unclassified_count,
        "classified_today":           classified_today,
        "estimated_minutes_to_clear": int(unclassified_count * 4 / 60),
    }


# ---------------------------------------------------------------------------
# GET /classifier/prompt  |  PUT /classifier/prompt
# ---------------------------------------------------------------------------

class PromptUpdateRequest(BaseModel):
    prompt: str


@app.get("/classifier/prompt")
def get_classifier_prompt():
    return {"prompt": classifier_module._SYSTEM_PROMPT}


@app.put("/classifier/prompt")
def update_classifier_prompt(body: PromptUpdateRequest):
    text = body.prompt.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Prompt cannot be empty")
    classifier_module.set_system_prompt(text)
    return {"status": "updated", "length": len(text)}


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
