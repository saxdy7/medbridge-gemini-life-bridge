"""Opt-in, expiring storage for human-verified handoffs.

MedBridge stores nothing by default. Only when a clinician or caregiver explicitly presses
"Save handoff link" after the human-confirmation gate is the *server-built* verified output
saved, under an unguessable 128-bit id, for a limited time (default 24 h).

Backends:
* ``FirestoreCaseStore`` - Google Cloud Firestore (used on Cloud Run). Documents carry an
  ``expires_at`` timestamp so a Firestore TTL policy deletes them automatically; reads also
  check expiry, so an expired case is never served even before TTL cleanup runs.
* ``InMemoryCaseStore`` - bounded, expiring dict for local runs, tests and as a fallback.

There are no accounts: possession of the link is the access control (like a signed share
link), and deletion requires a separate random delete token whose SHA-256 hash is all we keep.
"""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import time
from collections import OrderedDict
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Protocol

from app.schemas import StorageBackend

logger = logging.getLogger("medbridge.case_store")

CASE_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{22}$")
DEFAULT_TTL_SECONDS = 24 * 60 * 60
MAX_TTL_SECONDS = 7 * 24 * 60 * 60
FIRESTORE_COLLECTION = "handoff_cases"

Clock = Callable[[], float]


@dataclass(frozen=True)
class StoredCase:
    """A saved, server-built verified handoff and its lifetime (Unix seconds)."""

    case_id: str
    saved_at: float
    expires_at: float
    result: dict[str, Any]


@dataclass(frozen=True)
class SavedCaseReceipt:
    """Returned once at save time; ``delete_token`` is never stored in clear."""

    case_id: str
    delete_token: str
    saved_at: float
    expires_at: float


def new_case_id() -> str:
    """128 bits of randomness, URL-safe (22 chars)."""
    return secrets.token_urlsafe(16)


def is_valid_case_id(case_id: str) -> bool:
    """Check the id format before any lookup (22 URL-safe characters)."""
    return bool(CASE_ID_PATTERN.fullmatch(case_id or ""))


def hash_token(token: str) -> str:
    """SHA-256 hex digest of a delete token."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def token_matches(token: str, token_hash: str) -> bool:
    """Compare a presented delete token with its stored hash in constant time."""
    return hmac.compare_digest(hash_token(token or ""), token_hash or "")


class CaseStore(Protocol):
    """Interface shared by every storage backend."""

    backend: StorageBackend

    async def save(self, result: dict[str, Any], ttl_seconds: int) -> SavedCaseReceipt:
        """Store ``result`` for ``ttl_seconds`` and return its id and one-time delete token."""
        ...

    async def get(self, case_id: str) -> StoredCase | None:
        """Return the case if it exists and has not expired."""
        ...

    async def delete(self, case_id: str, delete_token: str) -> bool:
        """Delete the case when ``delete_token`` matches; return whether it was deleted."""
        ...


class InMemoryCaseStore:
    """Bounded LRU-style store with expiry. Data lives only in this process's memory."""

    backend: StorageBackend = "memory"

    def __init__(self, max_items: int = 500, clock: Clock = time.time) -> None:
        """Keep at most ``max_items`` cases; ``clock`` is injectable for tests."""
        self._items: OrderedDict[str, tuple[StoredCase, str]] = OrderedDict()
        self._max_items = max_items
        self._clock = clock
        self._lock = asyncio.Lock()

    def _purge_expired(self) -> None:
        now = self._clock()
        for key in [k for k, (case, _) in self._items.items() if case.expires_at <= now]:
            del self._items[key]

    async def save(self, result: dict[str, Any], ttl_seconds: int) -> SavedCaseReceipt:
        """Store ``result`` for ``ttl_seconds`` and return its id and one-time delete token."""
        async with self._lock:
            self._purge_expired()
            now = self._clock()
            case_id, delete_token = new_case_id(), secrets.token_urlsafe(24)
            case = StoredCase(case_id, now, now + ttl_seconds, result)
            self._items[case_id] = (case, hash_token(delete_token))
            while len(self._items) > self._max_items:
                self._items.popitem(last=False)
            return SavedCaseReceipt(case_id, delete_token, case.saved_at, case.expires_at)

    async def get(self, case_id: str) -> StoredCase | None:
        """Return the case if it exists and has not expired."""
        async with self._lock:
            self._purge_expired()
            entry = self._items.get(case_id)
            return entry[0] if entry else None

    async def delete(self, case_id: str, delete_token: str) -> bool:
        """Delete the case when ``delete_token`` matches; return whether it was deleted."""
        async with self._lock:
            entry = self._items.get(case_id)
            if not entry or not token_matches(delete_token, entry[1]):
                return False
            del self._items[case_id]
            return True


class FirestoreCaseStore:
    """Google Cloud Firestore backend (Native mode). Pass an AsyncClient-compatible object."""

    backend: StorageBackend = "firestore"

    def __init__(self, client: Any, collection: str = FIRESTORE_COLLECTION, clock: Clock = time.time) -> None:  # noqa: ANN401 - AsyncClient or a test double
        """Wrap ``client.collection(collection)``; ``clock`` is injectable for tests."""
        self._collection = client.collection(collection)
        self._clock = clock

    async def save(self, result: dict[str, Any], ttl_seconds: int) -> SavedCaseReceipt:
        """Store ``result`` for ``ttl_seconds`` and return its id and one-time delete token."""
        now = self._clock()
        case_id, delete_token = new_case_id(), secrets.token_urlsafe(24)
        await self._collection.document(case_id).set(
            {
                "result": result,
                "saved_at": datetime.fromtimestamp(now, UTC),
                # Firestore TTL policy on this field deletes the document automatically.
                "expires_at": datetime.fromtimestamp(now + ttl_seconds, UTC),
                "delete_token_sha256": hash_token(delete_token),
            }
        )
        return SavedCaseReceipt(case_id, delete_token, now, now + ttl_seconds)

    async def _read(self, case_id: str) -> dict[str, Any] | None:
        snapshot = await self._collection.document(case_id).get()
        if not snapshot.exists:
            return None
        data = snapshot.to_dict() or {}
        if data["expires_at"].timestamp() <= self._clock():
            # Expired: delete now so data never outlives its TTL, even where the TTL policy is unavailable.
            await self._collection.document(case_id).delete()
            return None
        return data

    async def get(self, case_id: str) -> StoredCase | None:
        """Return the case if it exists and has not expired."""
        data = await self._read(case_id)
        if data is None:
            return None
        return StoredCase(
            case_id=case_id,
            saved_at=data["saved_at"].timestamp(),
            expires_at=data["expires_at"].timestamp(),
            result=data["result"],
        )

    async def delete(self, case_id: str, delete_token: str) -> bool:
        """Delete the case when ``delete_token`` matches; return whether it was deleted."""
        data = await self._read(case_id)
        if data is None or not token_matches(delete_token, data.get("delete_token_sha256", "")):
            return False
        await self._collection.document(case_id).delete()
        return True


def ttl_seconds_from_env() -> int:
    """Read CASE_TTL_HOURS, clamped to between 5 minutes and 7 days."""
    try:
        hours = float(os.getenv("CASE_TTL_HOURS", "24"))
    except ValueError:
        return DEFAULT_TTL_SECONDS
    return int(min(max(hours * 3600, 300), MAX_TTL_SECONDS))


def firestore_client_kwargs() -> dict[str, Any]:
    """Build Firestore client arguments from the environment.

    On Cloud Run the runtime service account is used automatically (Application Default Credentials).
    Elsewhere (e.g. Render) ``FIRESTORE_CREDENTIALS_JSON`` holds a Firestore-only service-account key.
    """
    kwargs: dict[str, Any] = {"project": os.getenv("GOOGLE_CLOUD_PROJECT") or None}
    raw_key = os.getenv("FIRESTORE_CREDENTIALS_JSON", "").strip()
    if raw_key:
        from google.oauth2 import service_account  # noqa: PLC0415

        info = json.loads(raw_key)
        kwargs["credentials"] = service_account.Credentials.from_service_account_info(info)  # type: ignore[no-untyped-call]  # google-auth ships without type hints
        kwargs["project"] = kwargs["project"] or info.get("project_id")
    return kwargs


def build_case_store() -> CaseStore:
    """Firestore when CASE_STORE=firestore (and the client loads), otherwise in-memory."""
    if os.getenv("CASE_STORE", "memory").strip().lower() == "firestore":
        try:
            # Lazy import: the Firestore SDK is only loaded when that backend is configured.
            from google.cloud import firestore  # noqa: PLC0415

            return FirestoreCaseStore(firestore.AsyncClient(**firestore_client_kwargs()))
        except Exception as exc:  # pragma: no cover - depends on cloud credentials
            logger.warning("Firestore unavailable (%s); using in-memory case store.", type(exc).__name__)
    return InMemoryCaseStore()
