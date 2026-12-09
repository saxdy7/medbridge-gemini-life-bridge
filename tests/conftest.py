"""Shared fixtures: isolate per-test state that lives in module-level caches."""

from __future__ import annotations

import pytest

from app.gemini_pipeline import get_gemini_client
from app.main import rate_limiter


@pytest.fixture(autouse=True)
def _reset_shared_state():
    """Each test starts with an empty rate limiter and no cached (possibly mocked) Gemini client."""
    rate_limiter.reset()
    get_gemini_client.cache_clear()
    yield
    rate_limiter.reset()
    get_gemini_client.cache_clear()
