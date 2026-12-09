"""Shared fixtures: isolate per-test state that lives in module-level caches."""

from __future__ import annotations

import os

import pytest

# Tests never touch real cloud storage, even when a developer's .env enables Firestore.
# Set before the app is imported: real environment variables take precedence over .env.
os.environ["CASE_STORE"] = "memory"
os.environ.pop("FIRESTORE_CREDENTIALS_JSON", None)

from app.gemini_pipeline import get_gemini_client
from app.main import rate_limiter


@pytest.fixture(autouse=True)
def _reset_shared_state(monkeypatch):
    """Each test starts offline: no real API key (even if a local .env has one), an empty
    rate limiter and no cached (possibly mocked) Gemini client. Tests that need a key set a fake one."""
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    rate_limiter.reset()
    get_gemini_client.cache_clear()
    yield
    rate_limiter.reset()
    get_gemini_client.cache_clear()
