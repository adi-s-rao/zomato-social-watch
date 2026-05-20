from datetime import datetime
from email.utils import parsedate_to_datetime
from typing import Any

import feedparser

_FEEDS = [
    {"url": "https://economictimes.indiatimes.com/rssfeedsdefault.cms", "pub": "Economic Times"},
    {"url": "https://feeds.feedburner.com/NDTV-LatestNews", "pub": "NDTV"},
    {"url": "https://inc42.com/feed/", "pub": "Inc42"},
    {"url": "https://entrackr.com/feed/", "pub": "Entrackr"},
    {"url": "https://yourstory.com/feed", "pub": "YourStory"},
    {"url": "https://www.moneycontrol.com/rss/latestnews.xml", "pub": "Moneycontrol"},
    {"url": "https://www.business-standard.com/rss/latest.rss", "pub": "Business Standard"},
    {"url": "https://www.livemint.com/rss/news", "pub": "Mint"},
]

_TIER1 = {"Economic Times", "NDTV", "Hindustan Times"}
_TIER2 = {"Inc42", "YourStory", "Entrackr"}
_KEYWORDS = {"zomato", "blinkit"}


def _reach_tier(pub: str) -> str:
    if pub in _TIER1:
        return "tier1"
    if pub in _TIER2:
        return "tier2"
    return "tier3"


def _parse_published(entry: Any) -> datetime | None:
    raw = getattr(entry, "published", None)
    if not raw:
        return None
    try:
        return parsedate_to_datetime(raw)
    except Exception:
        return None


def scrape_rss() -> list[dict]:
    seen: dict[str, dict] = {}

    try:
        for feed_info in _FEEDS:
            try:
                feed = feedparser.parse(feed_info["url"])
                for entry in feed.entries:
                    title = getattr(entry, "title", "") or ""
                    summary = getattr(entry, "summary", "") or ""
                    combined = (title + " " + summary).lower()
                    if not any(kw in combined for kw in _KEYWORDS):
                        continue

                    source_id = getattr(entry, "id", None) or entry.get("link", "")
                    if not source_id or source_id in seen:
                        continue

                    seen[source_id] = {
                        "source": "rss",
                        "source_id": source_id,
                        "content": f"{title} {summary}".strip(),
                        "author": getattr(entry, "author", None),
                        "url": entry.get("link", ""),
                        "engagement_count": 0,
                        "published_at": _parse_published(entry),
                        "raw_metadata": {
                            "publication": feed_info["pub"],
                            "reach_tier": _reach_tier(feed_info["pub"]),
                        },
                    }
            except Exception:
                continue

    except Exception:
        return []

    return list(seen.values())
