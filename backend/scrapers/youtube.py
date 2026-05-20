import os
from datetime import datetime, timedelta, timezone

from dotenv import load_dotenv
from googleapiclient.discovery import build

load_dotenv()

_SEARCH_QUERY = "zomato"
_MAX_VIDEO_RESULTS = 20
_MAX_COMMENTS_PER_VIDEO = 100
_RECENCY_WINDOW = timedelta(days=7)


def _parse_dt(iso: str) -> datetime | None:
    if not iso:
        return None
    try:
        return datetime.fromisoformat(iso.replace("Z", "+00:00"))
    except Exception:
        return None


def scrape_youtube() -> list[dict]:
    api_key = os.getenv("YOUTUBE_API_KEY")
    if not api_key:
        return []

    seen: dict[str, dict] = {}
    cutoff = datetime.now(timezone.utc) - _RECENCY_WINDOW

    try:
        youtube = build("youtube", "v3", developerKey=api_key)

        search_resp = youtube.search().list(
            q=_SEARCH_QUERY,
            part="snippet",
            maxResults=_MAX_VIDEO_RESULTS,
            type="video",
            order="date",
        ).execute()

        for item in search_resp.get("items", []):
            video_id = item["id"]["videoId"]
            snippet = item["snippet"]
            video_title = snippet.get("title", "")

            published_dt = _parse_dt(snippet.get("publishedAt", ""))
            if published_dt is None or published_dt < cutoff:
                continue

            try:
                comments_resp = youtube.commentThreads().list(
                    part="snippet",
                    videoId=video_id,
                    maxResults=_MAX_COMMENTS_PER_VIDEO,
                    order="relevance",
                ).execute()

                for thread in comments_resp.get("items", []):
                    comment_id = thread["id"]
                    if comment_id in seen:
                        continue

                    top = thread["snippet"]["topLevelComment"]["snippet"]

                    seen[comment_id] = {
                        "source": "youtube",
                        "source_id": comment_id,
                        "content": top.get("textDisplay", ""),
                        "author": top.get("authorDisplayName"),
                        "url": (
                            f"https://www.youtube.com/watch?v={video_id}"
                            f"&lc={comment_id}"
                        ),
                        "engagement_count": top.get("likeCount", 0),
                        "published_at": _parse_dt(top.get("publishedAt", "")),
                        "raw_metadata": {
                            "video_id": video_id,
                            "video_title": video_title,
                            "reply_count": thread["snippet"].get("totalReplyCount", 0),
                        },
                    }

            except Exception:
                # Comments may be disabled or quota exceeded for this video
                continue

    except Exception:
        return []

    return list(seen.values())
