"""Shared HTTP + compliance helpers for PathBridge source connectors.

Rules enforced here for every connector:
  * robots.txt is checked before any request (urllib.robotparser); disallowed URLs are never fetched.
  * One identifiable User-Agent, conservative timeouts and a minimum delay between requests per host.
  * Only public, unauthenticated endpoints. No login, CAPTCHA or paywall bypass.
"""
from __future__ import annotations

import hashlib
import html
import json
import re
import time
import urllib.error
import urllib.request
import urllib.robotparser
from datetime import date, datetime, timezone
from urllib.parse import urlparse

USER_AGENT = "PathBridgeBot/1.0 (student opportunity aggregator; respects robots.txt)"
MIN_DELAY_SECONDS = 1.5
_last_hit: dict[str, float] = {}
_robots: dict[str, urllib.robotparser.RobotFileParser | None] = {}


class Blocked(Exception):
    """Raised when robots.txt disallows a URL."""


def _robot_for(url: str):
    p = urlparse(url)
    base = f"{p.scheme}://{p.netloc}"
    if base not in _robots:
        rp = urllib.robotparser.RobotFileParser()
        try:
            req = urllib.request.Request(base + "/robots.txt", headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=15) as r:
                rp.parse(r.read().decode("utf-8", "replace").splitlines())
        except urllib.error.HTTPError as e:
            rp = None if e.code in (404, 410) else rp  # missing robots.txt = no restrictions
            if e.code not in (404, 410):
                rp.disallow_all = True
        except Exception:
            rp = urllib.robotparser.RobotFileParser()
            rp.disallow_all = True  # unreachable robots.txt: be conservative
        _robots[base] = rp
    return _robots[base]


def allowed(url: str) -> bool:
    rp = _robot_for(url)
    return True if rp is None else rp.can_fetch(USER_AGENT, url)


def _throttle(url: str):
    host = urlparse(url).netloc
    wait = MIN_DELAY_SECONDS - (time.monotonic() - _last_hit.get(host, 0))
    if wait > 0:
        time.sleep(wait)
    _last_hit[host] = time.monotonic()


def fetch_json(url: str, timeout: int = 25, retries: int = 1):
    if not allowed(url):
        raise Blocked(url)
    for attempt in range(retries + 1):
        _throttle(url)
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8", "replace"))
        except (TimeoutError, urllib.error.URLError):
            if attempt == retries:
                raise
            time.sleep(3)


def check_url(url: str, timeout: int = 12) -> int | str:
    """Return the HTTP status of a public listing URL (reads only the first bytes)."""
    if not url.startswith("https://"):
        return "insecure"
    if not allowed(url):
        return "robots"
    _throttle(url)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            r.read(2048)
            return r.status
    except urllib.error.HTTPError as e:
        return e.code
    except Exception:
        return "error"


_TAG_RE = re.compile(r"<[^>]+>")


def excerpt(text: str | None, limit: int = 320) -> str:
    """Short plain-text summary only - full descriptions stay on the original source."""
    t = html.unescape(_TAG_RE.sub(" ", text or ""))
    t = re.sub(r"\s+", " ", t).strip()
    if len(t) <= limit:
        return t
    cut = t[:limit].rsplit(" ", 1)[0]
    return cut + "..."


def stable_id(prefix: str, raw: str) -> str:
    return f"{prefix}-{hashlib.sha1(raw.encode()).hexdigest()[:12].upper()}"


def iso_date(value) -> str | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00")).date().isoformat()
    except ValueError:
        return None


def now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def today() -> date:
    return date.today()
