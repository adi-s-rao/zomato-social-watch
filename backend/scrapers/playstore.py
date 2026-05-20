from datetime import datetime

from google_play_scraper import Sort, reviews

_APP_ID = "com.application.zomato"
_LANGUAGES = ["en", "hi"]
_COUNTRY = "in"
_COUNT = 200
_APP_URL = f"https://play.google.com/store/apps/details?id={_APP_ID}"


def scrape_playstore() -> list[dict]:
    seen: dict[str, dict] = {}

    try:
        for lang in _LANGUAGES:
            try:
                result, _ = reviews(
                    _APP_ID,
                    lang=lang,
                    country=_COUNTRY,
                    sort=Sort.NEWEST,
                    count=_COUNT,
                )
                for review in result:
                    source_id = review.get("reviewId", "")
                    if not source_id or source_id in seen:
                        continue

                    at = review.get("at")
                    published_at: datetime | None = at if isinstance(at, datetime) else None

                    seen[source_id] = {
                        "source": "playstore",
                        "source_id": source_id,
                        "content": review.get("content", ""),
                        "author": review.get("userName"),
                        "url": _APP_URL,
                        "engagement_count": review.get("thumbsUpCount", 0),
                        "published_at": published_at,
                        "raw_metadata": {
                            "score": review.get("score"),
                            "app_version": review.get("appVersion"),
                            "reply_content": review.get("replyContent"),
                            "language": lang,
                        },
                    }
            except Exception:
                continue

    except Exception:
        return []

    return list(seen.values())
