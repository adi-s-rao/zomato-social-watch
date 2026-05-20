import json
import logging
import os
import re
import time
import uuid
from datetime import datetime, timezone
from typing import Any

from google import genai
from google.genai import types
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Category weights
# ---------------------------------------------------------------------------

CATEGORY_WEIGHTS: dict[str, int] = {
    "food_safety": 10,
    "app_crisis": 9,
    "agent_misconduct": 7,
    "viral_negative": 7,
    "partner_conflict": 6,
    "regulatory": 6,
    "competitor": 5,
    "positive_pr": 3,
    "noise": 0,
}

# ---------------------------------------------------------------------------
# Emoji stripper
# ---------------------------------------------------------------------------

_EMOJI_RE = re.compile(
    "["
    "\U0001F300-\U0001F9FF"   # misc symbols & pictographs, emoticons
    "\U0001FA00-\U0001FA6F"   # chess symbols, etc.
    "\U0001FA70-\U0001FAFF"   # symbols & pictographs extended-A
    "\U00002702-\U000027B0"   # dingbats
    "\U000024C2-\U0001F251"   # enclosed characters
    "\U00002600-\U000026FF"   # misc symbols
    "]+",
    flags=re.UNICODE,
)


def strip_emojis(text: str) -> str:
    return _EMOJI_RE.sub("", text).strip()


# ---------------------------------------------------------------------------
# Reach score
# ---------------------------------------------------------------------------

def reach_score(
    source: str,
    engagement_count: int,
    publication_tier: str | None = None,
) -> float:
    n = engagement_count

    if source == "reddit":
        if n <= 10:   return 1.0
        if n <= 50:   return 3.0
        if n <= 100:  return 5.0
        if n <= 200:  return 6.0
        if n <= 500:  return 7.0
        if n <= 1000: return 8.0
        if n <= 5000: return 9.0
        return 10.0

    if source == "playstore":
        if n == 0:    return 1.0
        if n <= 5:    return 3.0
        if n <= 20:   return 5.0
        if n <= 50:   return 7.0
        if n <= 100:  return 8.0
        return 9.0

    if source == "appstore":
        return 3.0

    if source in ("google_news", "rss"):
        return {"tier1": 9.0, "tier2": 7.0, "tier3": 5.0}.get(
            publication_tier or "", 3.0
        )

    if source == "youtube":
        if n <= 5:    return 2.0
        if n <= 50:   return 4.0
        if n <= 200:  return 6.0
        if n <= 1000: return 7.0
        return 9.0

    if source == "quora":
        return 4.0

    return 3.0  # unknown source


# ---------------------------------------------------------------------------
# Recency score
# ---------------------------------------------------------------------------

def recency_score(published_at: datetime | None) -> float:
    if published_at is None:
        return 0.0

    if published_at.tzinfo is None:
        published_at = published_at.replace(tzinfo=timezone.utc)

    age_min = (datetime.now(timezone.utc) - published_at).total_seconds() / 60

    if age_min < 15:    return 10.0
    if age_min < 30:    return 9.0
    if age_min < 60:    return 8.0
    if age_min < 120:   return 7.0
    if age_min < 240:   return 6.0
    if age_min < 480:   return 5.0
    if age_min < 960:   return 4.0
    if age_min < 1440:  return 3.0
    if age_min < 2160:  return 2.0
    if age_min < 2880:  return 1.0
    return 0.0


# ---------------------------------------------------------------------------
# Escalation score formula
# ---------------------------------------------------------------------------

def calculate_score(
    reach: float,
    severity: float,
    recency: float,
    category: str,
) -> float:
    weight = float(CATEGORY_WEIGHTS.get(category, 0))
    return round(
        (reach * 0.25) + (severity * 0.40) + (recency * 0.20) + (weight * 0.15),
        2,
    )


# ---------------------------------------------------------------------------
# Gemini prompt templates
# ---------------------------------------------------------------------------

_SYSTEM_PROMPT = """You are a social media intelligence classifier for Zomato's crisis monitoring team.

Analyse posts from Reddit, Google News, RSS news feeds, Play Store reviews, App Store reviews, YouTube comments, and Quora answers. Your output drives real-time alerts and escalations, so classify conservatively (prefer a higher severity when uncertain between two levels).

═══════════════════════════════════════════
CATEGORIES — choose exactly one
═══════════════════════════════════════════
food_safety       — Contaminated food, foreign objects, food poisoning, expired / spoiled delivery, FSSAI hygiene violations at Zomato-listed restaurants, health risks from Blinkit groceries.
app_crisis        — App crash, payment failure, OTP loop, order-tracking outage, widespread delivery ETA bug, data breach, account hijack.
agent_misconduct  — Delivery agent harassment, theft, assault, stalking, rash driving causing harm, criminal activity while on duty.
viral_negative    — Influencer callout, meme-driven boycott, Twitter/Instagram storm, coordinated negative hashtag, celebrity complaint, content going viral with negative framing.
partner_conflict  — Restaurant / cloud kitchen partner grievance: commission dispute, forced delisting, unfair penalties, late remittances, policy complaints from the supply side.
regulatory        — Government notice, FSSAI order, NCLT/court filing, tax raid, GST non-compliance allegation, CCI investigation, state-level ban threat.
competitor        — Post that positions Swiggy, Dunzo, Zepto, or other rival as clearly superior, or celebrates a Zomato failure while praising a competitor.
positive_pr       — Genuine praise, heartwarming delivery story, milestone coverage, employee spotlight, favorable analyst note, CSR coverage.
noise             — Spam, joke without viral potential, unrelated content, general question about ordering, post that barely mentions Zomato in passing.

═══════════════════════════════════════════
SEVERITY SCORE  (return a float 0.0 – 10.0)
═══════════════════════════════════════════
0 – 1   No brand risk (pure noise, general positive).
2 – 3   Minimal — isolated complaint, single low-engagement post, no media pickup.
4 – 5   Low-moderate — repeating pattern, some negative sentiment, might attract replies.
6 – 7   Moderate-high — credible media mention, influencer involved, safety concern isolated to one incident.
8 – 9   High — viral spread beginning, multiple corroborating reports, regulatory body named, safety risk affecting multiple customers.
10      Critical — mass safety incident, national media, regulatory shutdown risk, coordinated attack.

═══════════════════════════════════════════
AUTHOR TYPE — choose one
═══════════════════════════════════════════
consumer            Regular customer sharing personal experience.
restaurant_partner  Restaurant owner, cloud kitchen operator, or their staff.
journalist          News reporter, editor, or professional media person.
influencer          YouTuber, Instagram / Twitter influencer, content creator with a following.
unknown             Cannot determine from available context.

═══════════════════════════════════════════
LOCATION EXTRACTION
═══════════════════════════════════════════
location_explicit   City / region directly stated in text (e.g. "in Bangalore", "Mumbai outlet").
location_inferred   Location implied by context: subreddit name (r/delhi → Delhi), country-specific App Store review, publication headquartered in a city, etc.
location_final      Single best location for alerting. Prefer explicit over inferred. null if genuinely unknown.

═══════════════════════════════════════════
OUTPUT — return ONLY valid JSON, no markdown fences, no commentary outside JSON
═══════════════════════════════════════════
{
  "category": "<category_name>",
  "severity_score": <float 0.0–10.0>,
  "is_noise": <true|false>,
  "noise_reason": "<string explaining why it is noise, or null>",
  "location_explicit": "<string or null>",
  "location_inferred": "<string or null>",
  "location_final": "<string or null>",
  "author_type": "<consumer|restaurant_partner|journalist|influencer|unknown>",
  "gemini_reasoning": "<1–3 sentences: what the post says, why this category and severity>",
  "suggested_action": "<concrete next step for the Zomato ops / PR team>"
}"""


def _build_user_prompt(post: dict) -> str:
    source = post.get("source", "unknown")
    meta = post.get("raw_metadata") or {}
    engagement = post.get("engagement_count", 0)
    published_at = post.get("published_at")

    context_lines: list[str] = []
    if source == "reddit":
        if sub := meta.get("subreddit"):
            context_lines.append(f"Subreddit: r/{sub}")
        if flair := meta.get("flair"):
            context_lines.append(f"Flair: {flair}")
        context_lines.append(f"Upvotes: {engagement} | Comments: {meta.get('num_comments', 0)} | Ratio: {meta.get('upvote_ratio', '')}")

    elif source == "playstore":
        if rating := meta.get("score"):
            context_lines.append(f"Star rating: {rating}/5")
        if lang := meta.get("language"):
            context_lines.append(f"Review language: {lang}")

    elif source == "appstore":
        if rating := meta.get("rating"):
            context_lines.append(f"Star rating: {rating}/5")
        if country := meta.get("country"):
            context_lines.append(f"Store country: {country.upper()}")

    elif source in ("google_news", "rss"):
        if pub := meta.get("publication"):
            context_lines.append(f"Publication: {pub} (reach: {meta.get('reach_tier', 'unknown')})")

    elif source == "youtube":
        if vt := meta.get("video_title"):
            context_lines.append(f"Video: {vt}")
        context_lines.append(f"Comment likes: {engagement} | Replies: {meta.get('reply_count', 0)}")

    published_str = (
        published_at.isoformat()
        if isinstance(published_at, datetime)
        else str(published_at) if published_at else "unknown"
    )

    lines = [
        f"PLATFORM : {source}",
        f"AUTHOR   : {post.get('author') or 'unknown'}",
        f"PUBLISHED: {published_str}",
        f"URL      : {post.get('url', '')}",
    ]
    if context_lines:
        lines.append("CONTEXT  : " + " | ".join(context_lines))
    lines += ["", "CONTENT:", post.get("content", "")]

    return "\n".join(lines)


# ---------------------------------------------------------------------------
# Noise fallback
# ---------------------------------------------------------------------------

def _noise_result(reason: str) -> dict:
    return {
        "category": "noise",
        "severity_score": 0.0,
        "is_noise": True,
        "noise_reason": reason,
        "location_explicit": None,
        "location_inferred": None,
        "location_final": None,
        "author_type": "unknown",
        "gemini_reasoning": reason,
        "suggested_action": "No action required.",
    }


# ---------------------------------------------------------------------------
# Gemini classify
# ---------------------------------------------------------------------------

_VALID_CATEGORIES = set(CATEGORY_WEIGHTS.keys())
_VALID_AUTHOR_TYPES = {"consumer", "restaurant_partner", "journalist", "influencer", "unknown"}

# Strip markdown code fences Gemini sometimes wraps around JSON
_FENCE_RE = re.compile(r"^```[a-zA-Z]*\n?|\n?```$")


def gemini_classify(raw_post: dict) -> dict | None:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        logger.warning("GEMINI_API_KEY not set; falling back to noise")
        return _noise_result("GEMINI_API_KEY not configured")

    try:
        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model="gemini-2.0-flash",
            contents=_build_user_prompt(raw_post),
            config=types.GenerateContentConfig(
                system_instruction=_SYSTEM_PROMPT,
                response_mime_type="application/json",
                temperature=0.1,
                max_output_tokens=1000,
            ),
        )
        raw_text = _FENCE_RE.sub("", response.text.strip()).strip()
        result: dict = json.loads(raw_text)

    except json.JSONDecodeError as exc:
        logger.error("Gemini returned non-JSON: %s", exc)
        return _noise_result("Classifier returned invalid JSON")
    except Exception as exc:
        err_str = str(exc)
        if "429" in err_str or "RESOURCE_EXHAUSTED" in err_str:
            return None  # signal quota exhaustion — caller leaves post unclassified for retry
        logger.error("Gemini API error: %s", exc)
        return _noise_result(f"Classifier error: {type(exc).__name__}")

    time.sleep(4)  # stay under 15 RPM free tier (4 s gap = max 15/min)

    # Sanitise / fill defaults
    category = result.get("category", "noise")
    if category not in _VALID_CATEGORIES:
        logger.warning("Unknown category '%s'; remapping to noise", category)
        category = "noise"
    result["category"] = category

    try:
        result["severity_score"] = max(0.0, min(10.0, float(result.get("severity_score", 0.0))))
    except (TypeError, ValueError):
        result["severity_score"] = 0.0

    result["is_noise"] = bool(result.get("is_noise", category == "noise"))

    for nullable_field in ("noise_reason", "location_explicit", "location_inferred", "location_final"):
        result.setdefault(nullable_field, None)

    author_type = result.get("author_type", "unknown")
    if author_type not in _VALID_AUTHOR_TYPES:
        author_type = "unknown"
    result["author_type"] = author_type

    result.setdefault("gemini_reasoning", "")
    result.setdefault("suggested_action", "Monitor situation.")

    return result


# ---------------------------------------------------------------------------
# Pre-classification gates
# ---------------------------------------------------------------------------

_MAX_AGE_HOURS = 48
_MIN_CONTENT_CHARS = 15


def pre_classify_gates(raw_post: Any) -> tuple[bool, str]:
    content = getattr(raw_post, "content", "") or ""
    if len(strip_emojis(content)) < _MIN_CONTENT_CHARS:
        return False, "Content too short after emoji strip"

    # Use published_at first; fall back to scraped_at
    ref_time: datetime | None = (
        getattr(raw_post, "published_at", None)
        or getattr(raw_post, "scraped_at", None)
    )
    if ref_time is not None:
        if ref_time.tzinfo is None:
            ref_time = ref_time.replace(tzinfo=timezone.utc)
        age_h = (datetime.now(timezone.utc) - ref_time).total_seconds() / 3600
        if age_h > _MAX_AGE_HOURS:
            return False, f"Post too old ({age_h:.1f}h > {_MAX_AGE_HOURS}h)"

    return True, ""


# ---------------------------------------------------------------------------
# Main entry point
# ---------------------------------------------------------------------------

def classify_post(raw_post: Any) -> dict | None:
    """
    Takes a raw_post SQLAlchemy ORM object.
    Returns a dict ready to insert into classified_posts, or None if gated out.
    """
    passed, gate_reason = pre_classify_gates(raw_post)
    if not passed:
        logger.debug("Post %s gated: %s", getattr(raw_post, "id", "?"), gate_reason)
        return None

    source: str = getattr(raw_post, "source", "")
    engagement: int = getattr(raw_post, "engagement_count", 0)
    meta: dict = getattr(raw_post, "raw_metadata", None) or {}
    published_at: datetime | None = getattr(raw_post, "published_at", None)

    # Resolve publication tier for news sources
    publication_tier: str | None = None
    if source in ("google_news", "rss"):
        publication_tier = meta.get("reach_tier")
        if not publication_tier:
            pub = meta.get("publication", "")
            if pub in ("Economic Times", "NDTV", "Hindustan Times"):
                publication_tier = "tier1"
            elif pub in ("Inc42", "YourStory", "Entrackr"):
                publication_tier = "tier2"
            else:
                publication_tier = "tier3"

    # Build the dict Gemini expects
    post_dict: dict = {
        "source": source,
        "source_id": getattr(raw_post, "source_id", ""),
        "content": getattr(raw_post, "content", ""),
        "author": getattr(raw_post, "author", None),
        "url": getattr(raw_post, "url", ""),
        "engagement_count": engagement,
        "published_at": published_at,
        "raw_metadata": meta,
    }

    clf = gemini_classify(post_dict)
    if clf is None:
        print(f"Gemini quota exhausted, skipping post {getattr(raw_post, 'id', '?')} for retry")
        return None

    category = clf["category"]
    sev = clf["severity_score"]
    r = reach_score(source, engagement, publication_tier)
    rec = recency_score(published_at)
    esc = calculate_score(r, sev, rec, category)

    return {
        "id": str(uuid.uuid4()),
        "raw_post_id": str(getattr(raw_post, "id", "")),
        "category": category,
        "escalation_score": esc,
        "severity_score": sev,
        "reach_score": r,
        "recency_score": rec,
        "category_weight": float(CATEGORY_WEIGHTS.get(category, 0)),
        "is_noise": clf["is_noise"],
        "noise_reason": clf.get("noise_reason"),
        "location_explicit": clf.get("location_explicit"),
        "location_inferred": clf.get("location_inferred"),
        "location_final": clf.get("location_final"),
        "author_type": clf.get("author_type", "unknown"),
        "gemini_reasoning": clf.get("gemini_reasoning", ""),
        "suggested_action": clf.get("suggested_action", ""),
        "pattern_flag": False,
        "slack_alerted": False,
        "sheets_logged": False,
        "actions_fired": [],
    }
