import hashlib
import time

from playwright.sync_api import sync_playwright

# Run this scraper daily only — not on the 5-minute schedule.
# Playwright launches a full browser; rate-limit with 3-second delays between pages.

_QUORA_URLS = [
    "https://www.quora.com/What-do-you-think-of-Zomato",
    "https://www.quora.com/Is-Zomato-good-or-bad",
    "https://www.quora.com/What-is-wrong-with-Zomato",
]

# Selectors tried in order; first match wins.
_ANSWER_SELECTORS = [
    ".q-box.qu-userSelect--text",
    "[class*='q-text'][class*='qu-display--block']",
    "div[class*='spacing_log_answer_content']",
    ".q-text",
]

_MIN_ANSWER_LEN = 30


def _make_source_id(url: str, text: str) -> str:
    raw = (url + text[:50]).encode()
    return hashlib.sha256(raw).hexdigest()[:20]


def scrape_quora() -> list[dict]:
    seen: dict[str, dict] = {}

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            ctx = browser.new_context(
                user_agent=(
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/124.0.0.0 Safari/537.36"
                ),
                viewport={"width": 1280, "height": 900},
            )

            for idx, url in enumerate(_QUORA_URLS):
                if idx > 0:
                    time.sleep(3)

                try:
                    page = ctx.new_page()
                    page.goto(url, wait_until="domcontentloaded", timeout=30_000)
                    # Give JS-rendered content a moment to settle
                    page.wait_for_timeout(3_000)

                    elements = []
                    for selector in _ANSWER_SELECTORS:
                        elements = page.query_selector_all(selector)
                        if elements:
                            break

                    for el in elements:
                        try:
                            text = (el.inner_text() or "").strip()
                        except Exception:
                            continue
                        if len(text) < _MIN_ANSWER_LEN:
                            continue

                        source_id = _make_source_id(url, text)
                        if source_id in seen:
                            continue

                        seen[source_id] = {
                            "source": "quora",
                            "source_id": source_id,
                            "content": text,
                            "author": None,
                            "url": url,
                            "engagement_count": 0,
                            "published_at": None,
                            "raw_metadata": {"question_url": url},
                        }

                    page.close()
                except Exception:
                    continue

            browser.close()

    except Exception:
        return []

    return list(seen.values())
