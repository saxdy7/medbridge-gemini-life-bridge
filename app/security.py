"""Request-level security: rate limiting, HTTP hardening headers and HMAC confirmation tokens."""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import time
from collections import deque
from collections.abc import Awaitable, Callable

from fastapi import Request, Response
from fastapi.responses import JSONResponse

from app.config import (
    CONTENT_SECURITY_POLICY,
    RATE_LIMIT_PER_MINUTE,
    RATE_LIMIT_WINDOW_SECONDS,
    RATE_LIMITED_PATHS,
)

CallNext = Callable[[Request], Awaitable[Response]]

# Stable across instances when SESSION_SECRET is set (Secret Manager / Render); random per process otherwise.
_SESSION_SECRET: bytes = (os.getenv("SESSION_SECRET") or secrets.token_hex(32)).encode("utf-8")

_STATIC_SECURITY_HEADERS: dict[str, str] = {
    "Content-Security-Policy": CONTENT_SECURITY_POLICY,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), geolocation=(), microphone=(self)",
}
_NO_STORE_HEADERS: dict[str, str] = {
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    "Pragma": "no-cache",
}


class SlidingWindowRateLimiter:
    """In-memory sliding-window limiter keyed by client IP (per-instance scope)."""

    def __init__(self, max_requests: int, window_seconds: float) -> None:
        """Allow at most ``max_requests`` hits per key within ``window_seconds``."""
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = {}

    def allow(self, key: str) -> bool:
        """Record a hit for ``key`` and return whether it is within the limit."""
        now = time.monotonic()
        hits = self._hits.setdefault(key, deque())
        while hits and now - hits[0] > self.window_seconds:
            hits.popleft()
        if len(hits) >= self.max_requests:
            return False
        hits.append(now)
        return True

    def reset(self) -> None:
        """Forget every recorded hit (used by tests)."""
        self._hits.clear()


rate_limiter = SlidingWindowRateLimiter(RATE_LIMIT_PER_MINUTE, RATE_LIMIT_WINDOW_SECONDS)


def client_ip(request: Request) -> str:
    """Return the client IP behind a proxy (first X-Forwarded-For hop), else the socket peer."""
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _too_many_requests() -> Response:
    return JSONResponse(
        status_code=429,
        content={"detail": "Too many requests. Please wait a minute and try again."},
        headers={"Retry-After": str(int(RATE_LIMIT_WINDOW_SECONDS))},
    )


async def security_headers_middleware(request: Request, call_next: CallNext) -> Response:
    """Rate-limit write endpoints and attach CSP, anti-framing and no-store headers to every response."""
    path = request.url.path
    if request.method == "POST" and path in RATE_LIMITED_PATHS and not rate_limiter.allow(client_ip(request)):
        response = _too_many_requests()
    else:
        response = await call_next(request)
    response.headers.update(_STATIC_SECURITY_HEADERS)
    if path.startswith("/api/") or path == "/health":
        response.headers.update(_NO_STORE_HEADERS)
    return response


def sign_confirmation_token(analysis_id: str) -> str:
    """Return the HMAC-SHA256 confirmation token bound to ``analysis_id``."""
    return hmac.new(_SESSION_SECRET, analysis_id.encode("utf-8"), hashlib.sha256).hexdigest()


def verify_confirmation_token(analysis_id: str, token: str) -> bool:
    """Check ``token`` against ``analysis_id`` in constant time."""
    return hmac.compare_digest(sign_confirmation_token(analysis_id), (token or "").strip())
