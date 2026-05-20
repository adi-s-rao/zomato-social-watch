"""
Reddit scraper — three-layer fallback, no API keys required.

Layer 1: Redlib (privacy-first Reddit frontends with public JSON)
Layer 2: Reddit public JSON (no-auth, rate-limited)
Layer 3: PullPush API (Pushshift successor, no-auth)
"""

import time
from datetime import datetime, timezone
from typing import Optional

import httpx

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------

_SUBREDDITS = [
    "india", "bangalore", "mumbai", "delhi", "hyderabad",
    "chennai", "pune", "IndianFood", "zomato",
]

_KEYWORDS = {"zomato", "blinkit", "hyperpure", "deepinder", "eternal limited"}

_REDLIB_INSTANCES = [
    "https://redlib.catsarch.com",
    "https://redlib.privacyredirect.com",
    "https://rl.bloat.cat",
]

_REDDIT_HEADERS = {
    "User-Agent": "ZomatoSocialWatch/1.0 (social monitoring; non-commercial)",
    "Accept": "application/json",
}

# ---------------------------------------------------------------------------
# Keyword filter
# ---------------------------------------------------------------------------

def _matches(text: str) -> bool:
    t = text.lower()
    return any(k in t for k in _KEYWORDS)


# ---------------------------------------------------------------------------
# Shared post parsers
# ---------------------------------------------------------------------------

def _parse_reddit_post(data: dict, layer: str) -> Optional[dict]:
    """Parse a Reddit-format post data dict (from .json API) into our schema."""
    post_id = data.get("id", "")
    if not post_id:
        return None

    title    = data.get("title", "") or ""
    selftext = data.get("selftext", "") or ""
    content  = f"{title} {selftext}".strip()

    if not _matches(content):
        return None

    created_utc = data.get("created_utc") or 0
    try:
        published_at: Optional[datetime] = datetime.fromtimestamp(
            float(created_utc), tz=timezone.utc
        )
    except (ValueError, OSError, OverflowError):
        published_at = None

    permalink = data.get("permalink", "")
    url = (
        f"https://reddit.com{permalink}"
        if permalink
        else f"https://reddit.com/r/{data.get('subreddit', '')}/comments/{post_id}/"
    )

    return {
        "source":           "reddit",
        "source_id":        post_id,
        "content":          content,
        "author":           data.get("author"),
        "url":              url,
        "engagement_count": int(data.get("score", 0)),
        "published_at":     published_at,
        "raw_metadata": {
            "subreddit":    data.get("subreddit", ""),
            "num_comments": int(data.get("num_comments", 0)),
            "flair":        data.get("link_flair_text"),
            "reddit_layer": layer,
        },
    }


def _parse_pullpush_submission(item: dict) -> Optional[dict]:
    post_id = item.get("id", "")
    if not post_id:
        return None

    title    = item.get("title", "") or ""
    selftext = item.get("selftext", "") or ""
    content  = f"{title} {selftext}".strip()

    if not _matches(content):
        return None

    created_utc = item.get("created_utc") or 0
    try:
        published_at: Optional[datetime] = datetime.fromtimestamp(
            float(created_utc), tz=timezone.utc
        )
    except (ValueError, OSError, OverflowError):
        published_at = None

    subreddit = item.get("subreddit", "")
    url = (
        item.get("url")
        or f"https://reddit.com/r/{subreddit}/comments/{post_id}/"
    )

    return {
        "source":           "reddit",
        "source_id":        post_id,
        "content":          content,
        "author":           item.get("author"),
        "url":              url,
        "engagement_count": int(item.get("score", 0)),
        "published_at":     published_at,
        "raw_metadata": {
            "subreddit":    subreddit,
            "num_comments": int(item.get("num_comments", 0)),
            "flair":        item.get("link_flair_text"),
            "reddit_layer": "pullpush",
        },
    }


def _parse_pullpush_comment(item: dict) -> Optional[dict]:
    comment_id = item.get("id", "")
    if not comment_id:
        return None

    body = item.get("body", "") or ""
    if not _matches(body):
        return None

    created_utc = item.get("created_utc") or 0
    try:
        published_at: Optional[datetime] = datetime.fromtimestamp(
            float(created_utc), tz=timezone.utc
        )
    except (ValueError, OSError, OverflowError):
        published_at = None

    subreddit = item.get("subreddit", "")
    link_id   = item.get("link_id", "").replace("t3_", "")
    url = f"https://reddit.com/r/{subreddit}/comments/{link_id}/_/{comment_id}/"

    return {
        "source":           "reddit",
        "source_id":        f"c_{comment_id}",
        "content":          body,
        "author":           item.get("author"),
        "url":              url,
        "engagement_count": int(item.get("ups", 0)),
        "published_at":     published_at,
        "raw_metadata": {
            "subreddit":    subreddit,
            "num_comments": 0,
            "flair":        None,
            "reddit_layer": "pullpush_comment",
        },
    }


# ---------------------------------------------------------------------------
# Layer 1: Redlib
# ---------------------------------------------------------------------------

def _try_redlib(client: httpx.Client) -> list[dict]:
    for instance in _REDLIB_INSTANCES:
        seen: dict[str, dict] = {}
        results: list[dict]   = []

        try:
            for sub in _SUBREDDITS:
                try:
                    resp = client.get(
                        f"{instance}/r/{sub}/new.json?limit=25", timeout=10
                    )
                    resp.raise_for_status()
                    children = resp.json().get("data", {}).get("children", [])
                    for child in children:
                        post = _parse_reddit_post(child.get("data", {}), "redlib")
                        if post and post["source_id"] not in seen:
                            seen[post["source_id"]] = post
                            results.append(post)
                except Exception:
                    pass
                time.sleep(1)

            # Broad keyword search
            try:
                resp = client.get(
                    f"{instance}/search.json?q=zomato&sort=new&limit=25", timeout=10
                )
                resp.raise_for_status()
                children = resp.json().get("data", {}).get("children", [])
                for child in children:
                    post = _parse_reddit_post(child.get("data", {}), "redlib")
                    if post and post["source_id"] not in seen:
                        seen[post["source_id"]] = post
                        results.append(post)
            except Exception:
                pass

        except Exception:
            continue

        if results:
            print(f"Reddit: using Redlib ({instance}), got {len(results)} posts")
            return results

    return []


# ---------------------------------------------------------------------------
# Layer 2: Reddit public JSON (no auth)
# ---------------------------------------------------------------------------

def _try_reddit_public(client: httpx.Client) -> list[dict]:
    seen: dict[str, dict] = {}
    results: list[dict]   = []

    for sub in _SUBREDDITS:
        try:
            resp = client.get(
                f"https://www.reddit.com/r/{sub}/new.json?limit=25",
                headers=_REDDIT_HEADERS,
                timeout=15,
            )
            resp.raise_for_status()
            children = resp.json().get("data", {}).get("children", [])
            for child in children:
                post = _parse_reddit_post(child.get("data", {}), "reddit_public")
                if post and post["source_id"] not in seen:
                    seen[post["source_id"]] = post
                    results.append(post)
        except Exception:
            pass
        time.sleep(1)

    # Global search
    try:
        resp = client.get(
            "https://www.reddit.com/search.json?q=zomato&sort=new&limit=50",
            headers=_REDDIT_HEADERS,
            timeout=15,
        )
        resp.raise_for_status()
        children = resp.json().get("data", {}).get("children", [])
        for child in children:
            post = _parse_reddit_post(child.get("data", {}), "reddit_public")
            if post and post["source_id"] not in seen:
                seen[post["source_id"]] = post
                results.append(post)
    except Exception:
        pass

    if results:
        print(f"Reddit: using Reddit public JSON, got {len(results)} posts")
    return results


# ---------------------------------------------------------------------------
# Layer 3: PullPush
# ---------------------------------------------------------------------------

def _try_pullpush(client: httpx.Client) -> list[dict]:
    seen: dict[str, dict] = {}
    results: list[dict]   = []

    endpoints = [
        (
            "https://api.pullpush.io/reddit/search/submission/"
            "?q=zomato&size=25&sort=desc",
            _parse_pullpush_submission,
        ),
        (
            "https://api.pullpush.io/reddit/search/comment/"
            "?q=zomato&size=25&sort=desc",
            _parse_pullpush_comment,
        ),
    ]

    for url, parser in endpoints:
        try:
            resp = client.get(url, timeout=20)
            resp.raise_for_status()
            items = resp.json().get("data", [])
            for item in items:
                post = parser(item)
                if post and post["source_id"] not in seen:
                    seen[post["source_id"]] = post
                    results.append(post)
        except Exception:
            continue

    if results:
        print(f"Reddit: using PullPush, got {len(results)} posts")
    return results


# ---------------------------------------------------------------------------
# Public entry point
# ---------------------------------------------------------------------------

def scrape_reddit() -> list[dict]:
    """
    Three-layer Reddit scraper requiring no API keys.
    Layer 1 → Redlib  ·  Layer 2 → Reddit public JSON  ·  Layer 3 → PullPush
    """
    try:
        with httpx.Client(follow_redirects=True, timeout=30.0) as client:
            results = _try_redlib(client)
            if results:
                return results

            results = _try_reddit_public(client)
            if results:
                return results

            return _try_pullpush(client)

    except Exception:
        return []
