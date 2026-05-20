import logging
import os
from datetime import datetime, timezone
from typing import Any

import gspread
from dotenv import load_dotenv
from slack_sdk.webhook import WebhookClient

load_dotenv()

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Slack channel → webhook mapping
# ---------------------------------------------------------------------------

SLACK_TARGETS: dict[str, str | None] = {
    "ncr ops":       os.getenv("SLACK_WEBHOOK_NCR"),
    "delhi ops":     os.getenv("SLACK_WEBHOOK_NCR"),
    "bengaluru ops": os.getenv("SLACK_WEBHOOK_BLR"),
    "blr ops":       os.getenv("SLACK_WEBHOOK_BLR"),
    "mumbai ops":    os.getenv("SLACK_WEBHOOK_MUM"),
    "pr team":       os.getenv("SLACK_WEBHOOK_PR"),
    "comms":         os.getenv("SLACK_WEBHOOK_PR"),
    "legal":         os.getenv("SLACK_WEBHOOK_LEGAL"),
    "compliance":    os.getenv("SLACK_WEBHOOK_LEGAL"),
    "partner":       os.getenv("SLACK_WEBHOOK_PARTNER"),
    "main":          os.getenv("SLACK_WEBHOOK_MAIN"),
}

# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _get(obj: Any, field: str, default: Any = None) -> Any:
    """Read a field from either a plain dict or an ORM object."""
    if isinstance(obj, dict):
        return obj.get(field, default)
    return getattr(obj, field, default)


def _truncate(text: str, max_len: int) -> str:
    if not text:
        return ""
    return text[:max_len] + "…" if len(text) > max_len else text


def _ts_str(dt: datetime | None) -> str:
    if dt is None:
        return "unknown"
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.strftime("%Y-%m-%d %H:%M UTC")


def _raw_post_fields(classified_post: Any) -> dict[str, str]:
    """
    Pull URL / content / source from the related raw_post.
    Works for ORM objects with a loaded relationship and for dicts that embed
    a 'raw_post' sub-dict.
    """
    raw: Any = None
    if isinstance(classified_post, dict):
        raw = classified_post.get("raw_post")
    else:
        try:
            raw = getattr(classified_post, "raw_post", None)
        except Exception:
            pass
    if raw is None:
        return {"url": "", "content": "", "source": ""}
    return {
        "url":     _get(raw, "url", ""),
        "content": _get(raw, "content", ""),
        "source":  _get(raw, "source", ""),
    }


# Escalation-score → colour emoji
def _score_emoji(score: float) -> str:
    if score >= 8:  return "🔴"
    if score >= 6:  return "🟠"
    if score >= 4:  return "🟡"
    if score >= 2:  return "🟢"
    return "⚪"


_CATEGORY_EMOJI: dict[str, str] = {
    "food_safety":      "🧫",
    "app_crisis":       "💥",
    "agent_misconduct": "🚨",
    "viral_negative":   "🌊",
    "partner_conflict": "🤝",
    "regulatory":       "⚖️",
    "competitor":       "⚔️",
    "positive_pr":      "✨",
    "noise":            "🔇",
}

_SOURCE_LABEL: dict[str, str] = {
    "reddit":      "Reddit",
    "google_news": "Google News",
    "rss":         "News (RSS)",
    "playstore":   "Play Store",
    "appstore":    "App Store",
    "youtube":     "YouTube",
    "quora":       "Quora",
}


def _category_label(category: str) -> str:
    emoji = _CATEGORY_EMOJI.get(category, "📌")
    return f"{emoji} {category.replace('_', ' ').title()}"


def _source_label(source: str) -> str:
    return _SOURCE_LABEL.get(source, source.title())


# ---------------------------------------------------------------------------
# Block Kit builder helpers
# ---------------------------------------------------------------------------

def _header_block(text: str) -> dict:
    return {
        "type": "header",
        "text": {"type": "plain_text", "text": _truncate(text, 150), "emoji": True},
    }


def _section_md(text: str) -> dict:
    return {"type": "section", "text": {"type": "mrkdwn", "text": text}}


def _context_md(*texts: str) -> dict:
    return {
        "type": "context",
        "elements": [{"type": "mrkdwn", "text": t} for t in texts if t],
    }


def _divider() -> dict:
    return {"type": "divider"}


def _button_block(label: str, url: str) -> dict:
    return {
        "type": "actions",
        "elements": [
            {
                "type": "button",
                "text": {"type": "plain_text", "text": label, "emoji": True},
                "url": url,
                "action_id": "view_post",
            }
        ],
    }


# ---------------------------------------------------------------------------
# send_slack_alert
# ---------------------------------------------------------------------------

def send_slack_alert(
    classified_post: Any,
    target_webhook: str | None = None,
) -> bool:
    webhook_url = target_webhook or os.getenv("SLACK_WEBHOOK_MAIN")
    if not webhook_url:
        logger.warning("send_slack_alert: no webhook URL configured")
        return False

    try:
        cp = classified_post
        raw = _raw_post_fields(cp)

        category      = _get(cp, "category", "noise")
        esc_score     = float(_get(cp, "escalation_score", 0.0))
        sev_score     = float(_get(cp, "severity_score", 0.0))
        location      = _get(cp, "location_final") or "—"
        author_type   = _get(cp, "author_type", "unknown")
        reasoning     = _get(cp, "gemini_reasoning", "") or ""
        action        = _get(cp, "suggested_action", "") or ""
        classified_at = _get(cp, "classified_at", None)
        source        = raw["source"] or _get(cp, "source", "unknown")
        content       = raw["content"]
        url           = raw["url"]

        header_text = (
            f"{_score_emoji(esc_score)}  "
            f"{_category_label(category)}  ·  "
            f"{_source_label(source)}"
        )

        content_snippet = _truncate(content, 200) or "_No content available_"

        context_parts = [
            f"📍 *Location:* {location}",
            f"👤 *Author type:* {author_type.replace('_', ' ').title()}",
            f"🕐 *Classified:* {_ts_str(classified_at)}",
            f"📊 *Escalation:* {esc_score:.2f}  |  *Severity:* {sev_score:.1f}",
        ]

        blocks: list[dict] = [
            _header_block(header_text),
            _section_md(content_snippet),
            _context_md(*context_parts),
            _divider(),
        ]

        if reasoning:
            blocks.append(_section_md(f"_{_truncate(reasoning, 400)}_"))

        if action:
            blocks.append(_section_md(f"*✅ Suggested action:* {_truncate(action, 300)}"))

        if url:
            blocks.append(_button_block("🔗 View Post", url))

        client = WebhookClient(url=webhook_url)
        resp = client.send(blocks=blocks, text=header_text)
        if resp.status_code == 200:
            return True
        logger.error("Slack webhook returned %s: %s", resp.status_code, resp.body)
        return False

    except Exception as exc:
        logger.error("send_slack_alert failed: %s", exc)
        return False


# ---------------------------------------------------------------------------
# log_to_sheets
# ---------------------------------------------------------------------------

def log_to_sheets(classified_post: Any, raw_post: Any) -> bool:
    service_account_path = os.getenv("GOOGLE_SERVICE_ACCOUNT_JSON")
    sheet_id             = os.getenv("GOOGLE_SHEET_ID")

    if not service_account_path or not sheet_id:
        logger.warning("log_to_sheets: GOOGLE_SERVICE_ACCOUNT_JSON or GOOGLE_SHEET_ID not set")
        return False

    try:
        cp  = classified_post
        rp  = raw_post

        timestamp       = _ts_str(_get(cp, "classified_at", None))
        source          = _get(rp, "source", "")
        category        = _get(cp, "category", "")
        escalation      = float(_get(cp, "escalation_score", 0.0))
        severity        = float(_get(cp, "severity_score", 0.0))
        location_final  = _get(cp, "location_final") or ""
        content         = _get(rp, "content", "") or ""
        headline        = _truncate(content, 100)
        url             = _get(rp, "url", "") or ""
        author_type     = _get(cp, "author_type", "unknown")
        slack_alerted   = bool(_get(cp, "slack_alerted", False))
        reasoning       = _get(cp, "gemini_reasoning", "") or ""
        action          = _get(cp, "suggested_action", "") or ""

        row = [
            timestamp,
            source,
            category,
            round(escalation, 2),
            round(severity, 2),
            location_final,
            headline,
            url,
            author_type,
            str(slack_alerted),
            reasoning,
            action,
        ]

        gc        = gspread.service_account(filename=service_account_path)
        sh        = gc.open_by_id(sheet_id)
        worksheet = sh.sheet1
        worksheet.append_row(row, value_input_option="USER_ENTERED")
        return True

    except Exception as exc:
        logger.error("log_to_sheets failed: %s", exc)
        return False


# ---------------------------------------------------------------------------
# Fuzzy target resolution
# ---------------------------------------------------------------------------

def _resolve_target(target_key: str) -> tuple[str, str | None]:
    """
    Return (canonical_key, webhook_url).

    Match priority:
      1. Exact match (case-insensitive)
      2. A SLACK_TARGETS key that contains the query
      3. The query contains a SLACK_TARGETS key
      4. Falls back to "main"
    """
    query = target_key.lower().strip()

    if query in SLACK_TARGETS:
        return query, SLACK_TARGETS[query]

    # Key contains query string
    for key in SLACK_TARGETS:
        if query in key:
            return key, SLACK_TARGETS[key]

    # Query contains a known key
    for key in SLACK_TARGETS:
        if key in query:
            return key, SLACK_TARGETS[key]

    return "main", SLACK_TARGETS.get("main")


# ---------------------------------------------------------------------------
# send_chatbot_slack
# ---------------------------------------------------------------------------

def send_chatbot_slack(
    message_text: str,
    target_key: str,
    preview: bool = False,
) -> dict:
    """
    Send (or preview) a free-text message to a Slack channel resolved from
    `target_key`.

    Returns a dict:
      preview=True  → {"preview": True, "channel": str, "webhook_url": str|None,
                        "message": str}
      preview=False → {"success": bool, "channel": str}
    """
    matched_key, webhook_url = _resolve_target(target_key)

    if preview:
        return {
            "preview":     True,
            "channel":     matched_key,
            "webhook_url": webhook_url,
            "message":     message_text,
        }

    if not webhook_url:
        logger.warning("send_chatbot_slack: no webhook for channel '%s'", matched_key)
        return {"success": False, "channel": matched_key}

    try:
        blocks = [_section_md(message_text)]
        client = WebhookClient(url=webhook_url)
        resp   = client.send(blocks=blocks, text=message_text)
        ok     = resp.status_code == 200
        if not ok:
            logger.error(
                "send_chatbot_slack [%s] returned %s: %s",
                matched_key, resp.status_code, resp.body,
            )
        return {"success": ok, "channel": matched_key}

    except Exception as exc:
        logger.error("send_chatbot_slack failed: %s", exc)
        return {"success": False, "channel": matched_key}


# ---------------------------------------------------------------------------
# fire_pattern_alert
# ---------------------------------------------------------------------------

def fire_pattern_alert(pattern_alert: Any, sample_posts: list[Any]) -> bool:
    webhook_url = os.getenv("SLACK_WEBHOOK_MAIN")
    if not webhook_url:
        logger.warning("fire_pattern_alert: SLACK_WEBHOOK_MAIN not configured")
        return False

    try:
        category   = _get(pattern_alert, "category", "unknown")
        location   = _get(pattern_alert, "location", "—")
        post_count = int(_get(pattern_alert, "post_count", 0))
        created_at = _get(pattern_alert, "created_at", None)
        exceeded   = bool(_get(pattern_alert, "threshold_exceeded", False))

        cat_label      = _category_label(category)
        threshold_flag = "🚨 *Threshold exceeded*" if exceeded else "⚠️ Threshold approaching"
        window_str     = _ts_str(created_at)

        header_text = f"📈 Pattern Alert · {cat_label} · {location}"

        summary_text = (
            f"{threshold_flag}\n"
            f"*Category:* {cat_label}\n"
            f"*City / Region:* {location}\n"
            f"*Posts detected:* {post_count}\n"
            f"*Alert window opened:* {window_str}"
        )

        blocks: list[dict] = [
            _header_block(header_text),
            _section_md(summary_text),
            _divider(),
        ]

        # Top-3 sample excerpts
        top3 = sample_posts[:3]
        if top3:
            excerpts: list[str] = []
            for i, post in enumerate(top3, 1):
                content = _get(post, "content", "") or ""
                source  = _get(post, "source", "")
                excerpt = _truncate(content, 120)
                excerpts.append(f"*{i}.* [{_source_label(source)}] {excerpt}")

            blocks.append(_section_md("*Sample posts:*\n" + "\n\n".join(excerpts)))

        client = WebhookClient(url=webhook_url)
        resp   = client.send(blocks=blocks, text=header_text)
        if resp.status_code == 200:
            return True
        logger.error("fire_pattern_alert webhook returned %s: %s", resp.status_code, resp.body)
        return False

    except Exception as exc:
        logger.error("fire_pattern_alert failed: %s", exc)
        return False
