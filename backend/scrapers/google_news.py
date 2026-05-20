import re
from datetime import datetime
from email.utils import parsedate_to_datetime
from typing import Any

import feedparser
import httpx

_TAG_RE = re.compile(r"<[^>]+>")

_FEEDS = [
    "https://news.google.com/rss/search?q=zomato&hl=en-IN&gl=IN&ceid=IN:en",
    "https://news.google.com/rss/search?q=blinkit&hl=en-IN&gl=IN&ceid=IN:en",
    "https://news.google.com/rss/search?q=deepinder+goyal&hl=en-IN&gl=IN&ceid=IN:en",
]

_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
    )
}


def _parse_published(entry: Any) -> datetime | None:
    raw = getattr(entry, "published", None)
    if not raw:
        return None
    try:
        return parsedate_to_datetime(raw)
    except Exception:
        return None


def scrape_google_news() -> list[dict]:
    seen: dict[str, dict] = {}

    try:
        with httpx.Client(timeout=30.0, follow_redirects=True, headers=_HEADERS) as client:
            for feed_url in _FEEDS:
                try:
                    response = client.get(feed_url)
                    response.raise_for_status()
                    feed = feedparser.parse(response.text)

                    for entry in feed.entries:
                        source_id = getattr(entry, "id", None) or entry.get("link", "")
                        if not source_id or source_id in seen:
                            continue

                        publication = ""
                        src = getattr(entry, "source", None)
                        if src and hasattr(src, "title"):
                            publication = src.title

                        title   = getattr(entry, "title",   "") or ""
                        summary = getattr(entry, "summary", "") or ""
                        clean   = _TAG_RE.sub("", f"{title} {summary}").strip()

                        seen[source_id] = {
                            "source": "google_news",
                            "source_id": source_id,
                            "content": clean,
                            "author": None,
                            "url": entry.get("link", ""),
                            "engagement_count": 0,
                            "published_at": _parse_published(entry),
                            "raw_metadata": {
                                "publication": publication,
                                "feed_url": feed_url,
                            },
                        }
                except Exception:
                    continue

    except Exception:
        return []

    return list(seen.values())
