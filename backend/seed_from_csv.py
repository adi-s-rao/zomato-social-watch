"""
seed_from_csv.py - Import a classified-feed CSV into social_watch.db

Usage (from backend/ with venv active):
    python seed_from_csv.py path/to/zomato_classified_feed.csv
"""

import csv
import io
import json
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path

# Force UTF-8 output on Windows so box/check characters don't crash cp1252
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

from dotenv import load_dotenv

load_dotenv()

from database import SessionLocal, init_db
from models import ClassifiedPost, PatternAlert, RawPost

# ── Constants ────────────────────────────────────────────────────────────────

PATTERN_IDS = {
    "b03e23b6-32c4-4f79-8654-ba40b79c4810",
    "255d438a-6d53-48a2-b2e2-44b8806cb901",
}


# ── Helpers ──────────────────────────────────────────────────────────────────

def parse_bool(val: str) -> bool:
    return str(val).strip().lower() in ("true", "1", "yes")


def parse_float(val: str) -> float:
    try:
        return float(val)
    except (ValueError, TypeError):
        return 0.0


def parse_int(val: str) -> int:
    try:
        return int(val)
    except (ValueError, TypeError):
        return 0


def parse_dt(val: str) -> datetime | None:
    if not val or not val.strip():
        return None
    for fmt in (
        "%Y-%m-%dT%H:%M:%S.%f%z",
        "%Y-%m-%dT%H:%M:%S%z",
        "%Y-%m-%d %H:%M:%S%z",
        "%Y-%m-%dT%H:%M:%S.%f",
        "%Y-%m-%dT%H:%M:%S",
    ):
        try:
            dt = datetime.strptime(val.strip(), fmt)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt
        except ValueError:
            continue
    return None


def nullable(val: str) -> str | None:
    s = val.strip() if val else ""
    return s if s else None


def actions_fired(escalation_score: float, is_noise: bool) -> list[str]:
    if is_noise:
        return []
    if escalation_score >= 7.5:
        return ["slack_alert", "sheets_log"]
    if escalation_score >= 5.5:
        return ["sheets_log"]
    return []


# ── Main ─────────────────────────────────────────────────────────────────────

def main(csv_path: str) -> None:
    path = Path(csv_path)
    if not path.exists():
        print(f"ERROR: File not found — {csv_path}")
        sys.exit(1)

    init_db()
    db = SessionLocal()

    inserted = updated = skipped_no_raw = 0
    noise_count = high_count = medium_count = 0

    try:
        with path.open(newline="", encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            rows = list(reader)

        print(f"Read {len(rows)} rows from CSV.\n")

        for row in rows:
            raw_post_id      = row["raw_post_id"].strip()
            classified_id    = row["classified_post_id"].strip()

            # ── a. Check raw post exists ──────────────────────────────────
            raw_post = db.query(RawPost).filter(RawPost.id == raw_post_id).first()
            if not raw_post:
                print(f"  SKIP (no raw post): {raw_post_id}")
                skipped_no_raw += 1
                continue

            # ── b. Mark raw post as classified ────────────────────────────
            raw_post.is_classified = True

            # ── Parse fields ──────────────────────────────────────────────
            is_noise      = parse_bool(row["is_noise"])
            slack_alerted = parse_bool(row["slack_alerted"])
            sheets_logged = parse_bool(row["sheets_logged"])
            esc_score     = parse_float(row["escalation_score"])
            sev_score     = parse_float(row["severity_score"])
            reach         = parse_float(row["reach_score"])
            recency       = parse_float(row["recency_score"])
            cat_weight    = parse_float(row["category_weight"])
            classified_at = parse_dt(row["classified_at"]) or datetime.now(timezone.utc)
            pattern_flag  = raw_post_id in PATTERN_IDS
            fired         = actions_fired(esc_score, is_noise)

            cp_data = dict(
                raw_post_id       = raw_post_id,
                category          = row["category"].strip(),
                escalation_score  = esc_score,
                severity_score    = sev_score,
                reach_score       = reach,
                recency_score     = recency,
                category_weight   = cat_weight,
                is_noise          = is_noise,
                noise_reason      = nullable(row["noise_reason"]),
                location_explicit = nullable(row["location_explicit"]),
                location_inferred = nullable(row["location_inferred"]),
                location_final    = nullable(row["location_final"]),
                author_type       = row["author_type"].strip() or "unknown",
                gemini_reasoning  = row["gemini_reasoning"].strip(),
                suggested_action  = row["suggested_action"].strip(),
                pattern_flag      = pattern_flag,
                slack_alerted     = slack_alerted,
                sheets_logged     = sheets_logged,
                classified_at     = classified_at,
                actions_fired     = fired,
            )

            # ── c/d/e. Insert or update classified_post ───────────────────
            existing = db.query(ClassifiedPost).filter(
                ClassifiedPost.raw_post_id == raw_post_id
            ).first()

            if existing:
                for k, v in cp_data.items():
                    setattr(existing, k, v)
                updated += 1
                action_label = "UPDATED"
            else:
                cp = ClassifiedPost(id=classified_id, **cp_data)
                db.add(cp)
                inserted += 1
                action_label = "INSERTED"

            # Tally
            if not is_noise:
                noise_count += 1
            if esc_score >= 7.5:
                high_count += 1
            if esc_score >= 5.5:
                medium_count += 1

            print(f"  {action_label}: {raw_post_id[:8]}… "
                  f"cat={row['category']:<18} "
                  f"esc={esc_score:.2f}  "
                  f"{'PATTERN ' if pattern_flag else ''}"
                  f"{'NOISE' if is_noise else ''}")

        db.commit()
        print(f"\n✓ Committed {inserted} inserts + {updated} updates.")

        # ── 3. Pattern alert ──────────────────────────────────────────────
        pattern_alert = PatternAlert(
            id                  = str(uuid.uuid4()),
            category            = "food_safety",
            location            = "Kochi",
            post_count          = 2,
            threshold_exceeded  = True,
            sample_post_ids     = list(PATTERN_IDS),
            slack_alerted       = True,
            created_at          = datetime.now(timezone.utc),
            resolved_at         = None,
        )
        db.add(pattern_alert)
        db.commit()
        print("✓ Pattern alert inserted (food_safety / Kochi / 2 posts).")

        # ── 4. Summary ────────────────────────────────────────────────────
        total = inserted + updated
        print("\n" + "═" * 50)
        print("SUMMARY")
        print("═" * 50)
        print(f"  Rows processed        : {len(rows)}")
        print(f"  Skipped (no raw post) : {skipped_no_raw}")
        print(f"  Inserted              : {inserted}")
        print(f"  Updated               : {updated}")
        print(f"  Total classified      : {total}")
        print(f"  Non-noise posts       : {noise_count}")
        print(f"  Escalation >= 7.5     : {high_count}")
        print(f"  Escalation >= 5.5     : {medium_count}")
        print(f"  Pattern alerts added  : 1")
        print("═" * 50)

    except Exception as exc:
        db.rollback()
        print(f"\nERROR: {exc}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
    finally:
        db.close()


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python seed_from_csv.py <path_to_csv>")
        sys.exit(1)
    main(sys.argv[1])
