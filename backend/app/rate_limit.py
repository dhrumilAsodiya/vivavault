from __future__ import annotations

import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

from app.config import (
    RATE_LIMIT_GLOBAL_PER_DAY,
    RATE_LIMIT_PER_DAY,
    RATE_LIMIT_PER_MINUTE,
)

ONE_MINUTE = 60.0
ONE_DAY = 86_400.0

_lock = threading.Lock()
_ip_minute_hits: dict[str, deque[float]] = defaultdict(deque)
_ip_day_hits: dict[str, deque[float]] = defaultdict(deque)
_global_day_hits: deque[float] = deque()


def _prune(window: deque[float], cutoff: float) -> None:
    while window and window[0] <= cutoff:
        window.popleft()


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").strip()
    if forwarded:
        first_ip = forwarded.split(",", 1)[0].strip()
        if first_ip:
            return first_ip
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def enforce_sarvam_rate_limit(request: Request) -> None:
    """Protect Sarvam API credits with per-IP (minute + day) and global daily limits.

    In-memory per process (fine for a single free-tier web worker). Returns HTTP 429
    with a Retry-After header when a limit is exceeded.
    """
    now = time.monotonic()
    ip = _client_ip(request)

    with _lock:
        minute_q = _ip_minute_hits[ip]
        day_q = _ip_day_hits[ip]

        _prune(minute_q, now - ONE_MINUTE)
        _prune(day_q, now - ONE_DAY)
        _prune(_global_day_hits, now - ONE_DAY)

        if RATE_LIMIT_GLOBAL_PER_DAY > 0 and len(_global_day_hits) >= RATE_LIMIT_GLOBAL_PER_DAY:
            retry_after = max(1, int(_global_day_hits[0] + ONE_DAY - now))
            raise HTTPException(
                status_code=429,
                detail="Daily demo quota reached for today. Please try again tomorrow.",
                headers={"Retry-After": str(retry_after)},
            )

        if RATE_LIMIT_PER_DAY > 0 and len(day_q) >= RATE_LIMIT_PER_DAY:
            retry_after = max(1, int(day_q[0] + ONE_DAY - now))
            raise HTTPException(
                status_code=429,
                detail=(
                    f"You have reached the daily limit of {RATE_LIMIT_PER_DAY} "
                    "AI actions on this demo. Please try again tomorrow."
                ),
                headers={"Retry-After": str(retry_after)},
            )

        if RATE_LIMIT_PER_MINUTE > 0 and len(minute_q) >= RATE_LIMIT_PER_MINUTE:
            retry_after = max(1, int(minute_q[0] + ONE_MINUTE - now))
            raise HTTPException(
                status_code=429,
                detail=(
                    f"Too many requests. Wait {retry_after}s before starting "
                    "another question or answer."
                ),
                headers={"Retry-After": str(retry_after)},
            )

        minute_q.append(now)
        day_q.append(now)
        _global_day_hits.append(now)
