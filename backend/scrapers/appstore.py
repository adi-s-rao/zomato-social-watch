from datetime import datetime

import httpx

_APP_ID = "434613896"
_COUNTRIES = ["in", "ae", "us"]
_URL_TEMPLATE = (
    "https://itunes.apple.com/{country}/rss/customerreviews"
    "/page=1/sortBy=mostRecent/id={app_id}/json"
)


def _safe_label(node: object) -> str:
    if isinstance(node, dict):
        return node.get("label", "") or ""
    return ""


def _parse_rating(entry: dict) -> int | None:
    try:
        return int(_safe_label(entry.get("im:rating")))
    except (ValueError, TypeError):
        return None


def _parse_published(entry: dict) -> datetime | None:
    raw = _safe_label(entry.get("updated"))
    if not raw:
        return None
    try:
        return datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except Exception:
        return None


def _parse_url(entry: dict) -> str:
    link = entry.get("link", {})
    if isinstance(link, dict):
        return link.get("attributes", {}).get("href", "")
    if isinstance(link, list):
        for item in link:
            href = item.get("attributes", {}).get("href", "")
            if href:
                return href
    return ""


def scrape_appstore() -> list[dict]:
    seen: dict[str, dict] = {}

    try:
        with httpx.Client(timeout=30.0, follow_redirects=True) as client:
            for country in _COUNTRIES:
                try:
                    url = _URL_TEMPLATE.format(country=country, app_id=_APP_ID)
                    response = client.get(url)
                    response.raise_for_status()
                    data = response.json()

                    # entry[0] is app metadata, not a review — skip it
                    entries = data.get("feed", {}).get("entry", [])[1:]

                    for entry in entries:
                        source_id = _safe_label(entry.get("id"))
                        if not source_id or source_id in seen:
                            continue

                        title = _safe_label(entry.get("title"))
                        body = _safe_label(entry.get("content"))
                        author = _safe_label(
                            entry.get("author", {}).get("name")
                            if isinstance(entry.get("author"), dict)
                            else {}
                        )

                        seen[source_id] = {
                            "source": "appstore",
                            "source_id": source_id,
                            "content": f"{title} {body}".strip(),
                            "author": author or None,
                            "url": _parse_url(entry),
                            "engagement_count": 0,
                            "published_at": _parse_published(entry),
                            "raw_metadata": {
                                "rating": _parse_rating(entry),
                                "country": country,
                                "version": _safe_label(entry.get("im:version")),
                            },
                        }
                except Exception:
                    continue

    except Exception:
        return []

    return list(seen.values())
