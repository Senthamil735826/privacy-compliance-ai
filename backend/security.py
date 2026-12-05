"""Rate limiting and optional token authentication for public AI endpoints."""

from __future__ import annotations

from collections import defaultdict, deque
import hmac
import math
import os
import threading
import time
from typing import Deque, Dict

from fastapi import HTTPException, Request


def _env_int(name: str, default: int) -> int:
    raw = (os.getenv(name) or "").strip()
    if not raw:
        return default
    try:
        val = int(raw)
        return val if val > 0 else default
    except ValueError:
        return default


class SlidingWindowRateLimiter:
    """Thread-safe in-memory per-IP sliding-window rate limiter."""

    def __init__(self, window_seconds: int = 60) -> None:
        self.window_seconds = window_seconds
        self._buckets: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()

    def check(self, key: str, limit: int) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            dq = self._buckets[key]
            while dq and dq[0] <= cutoff:
                dq.popleft()
            if len(dq) >= limit:
                retry_after = max(1, math.ceil(self.window_seconds - (now - dq[0])))
                raise HTTPException(
                    status_code=429,
                    detail=(
                        f"Rate limit exceeded ({limit} requests per {self.window_seconds}s). "
                        f"Please wait {retry_after} seconds before trying again."
                    ),
                    headers={"Retry-After": str(retry_after)},
                )
            dq.append(now)


rate_limiter = SlidingWindowRateLimiter(window_seconds=60)


def get_client_ip(request: Request) -> str:
    """Extract client IP safely from X-Forwarded-For or socket peer."""
    forwarded = (request.headers.get("x-forwarded-for") or "").strip()
    if forwarded:
        first_ip = forwarded.split(",")[0].strip()
        if first_ip:
            return first_ip
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def enforce_optional_api_auth(request: Request) -> None:
    """Enforce Bearer / X-API-Key authentication only when API_ACCESS_TOKEN is configured."""
    configured_token = (os.getenv("API_ACCESS_TOKEN") or "").strip()
    if not configured_token:
        return

    auth_header = (request.headers.get("authorization") or "").strip()
    bearer_token = ""
    if auth_header.lower().startswith("bearer "):
        bearer_token = auth_header[7:].strip()

    api_key_header = (request.headers.get("x-api-key") or "").strip()
    supplied = bearer_token or api_key_header

    if not supplied or not hmac.compare_digest(supplied, configured_token):
        raise HTTPException(
            status_code=401,
            detail="Unauthorized: a valid API access token is required for this endpoint.",
            headers={"WWW-Authenticate": "Bearer"},
        )


def enforce_ai_endpoint_guard(request: Request | None, *, bucket: str, default_limit: int, env_var: str) -> None:
    """Apply optional token authentication and per-IP rate limiting for AI endpoints."""
    if request is None:
        return
    enforce_optional_api_auth(request)
    limit = _env_int(env_var, default_limit)
    client_ip = get_client_ip(request)
    rate_limiter.check(f"{bucket}:{client_ip}", limit)
