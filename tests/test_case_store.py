"""Opt-in expiring case storage: store backends (memory + Firestore via a fake client) and API."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient

from app import case_store as cs
from app.main import app

client = TestClient(app)


class FakeClock:
    def __init__(self, now: float = 1_800_000_000.0) -> None:
        self.now = now

    def __call__(self) -> float:
        return self.now


# --------------------------------------------------------------------------- memory backend


def test_case_ids_are_unguessable_and_validated():
    ids = {cs.new_case_id() for _ in range(200)}
    assert len(ids) == 200
    assert all(cs.is_valid_case_id(i) for i in ids)
    for bad in ["", "short", "../../etc/passwd", "a" * 23, "a" * 21 + "!"]:
        assert not cs.is_valid_case_id(bad)


def test_memory_store_save_get_expire_and_delete():
    clock = FakeClock()
    store = cs.InMemoryCaseStore(clock=clock)

    async def scenario():
        receipt = await store.save({"x": 1}, ttl_seconds=60)
        got = await store.get(receipt.case_id)
        assert got is not None and got.result == {"x": 1}
        assert not await store.delete(receipt.case_id, "wrong-token")
        assert await store.delete(receipt.case_id, receipt.delete_token)
        assert await store.get(receipt.case_id) is None

        expiring = await store.save({"y": 2}, ttl_seconds=60)
        clock.now += 61
        assert await store.get(expiring.case_id) is None
        assert not await store.delete(expiring.case_id, expiring.delete_token)

    asyncio.run(scenario())


def test_memory_store_is_bounded():
    store = cs.InMemoryCaseStore(max_items=3, clock=FakeClock())

    async def scenario():
        receipts = [await store.save({"n": i}, ttl_seconds=60) for i in range(5)]
        assert await store.get(receipts[0].case_id) is None
        assert (await store.get(receipts[-1].case_id)).result == {"n": 4}

    asyncio.run(scenario())


def test_delete_token_is_stored_only_as_hash():
    store = cs.InMemoryCaseStore(clock=FakeClock())
    receipt = asyncio.run(store.save({"x": 1}, ttl_seconds=60))
    _, stored_hash = store._items[receipt.case_id]
    assert receipt.delete_token not in stored_hash
    assert stored_hash == cs.hash_token(receipt.delete_token)


# --------------------------------------------------------------------------- firestore backend


class FakeSnapshot:
    def __init__(self, data):
        self._data = data
        self.exists = data is not None

    def to_dict(self):
        return dict(self._data) if self._data is not None else None


class FakeDocument:
    def __init__(self, docs: dict, doc_id: str) -> None:
        self._docs, self._id = docs, doc_id

    async def set(self, data):
        self._docs[self._id] = data

    async def get(self):
        return FakeSnapshot(self._docs.get(self._id))

    async def delete(self):
        self._docs.pop(self._id, None)


class FakeCollection:
    def __init__(self) -> None:
        self.docs: dict = {}

    def document(self, doc_id):
        return FakeDocument(self.docs, doc_id)


class FakeFirestoreClient:
    def __init__(self) -> None:
        self.collections: dict[str, FakeCollection] = {}

    def collection(self, name):
        return self.collections.setdefault(name, FakeCollection())


def test_firestore_store_round_trip_with_ttl_field():
    clock = FakeClock()
    fake = FakeFirestoreClient()
    store = cs.FirestoreCaseStore(fake, clock=clock)
    assert store.backend == "firestore"

    async def scenario():
        receipt = await store.save({"triage": "RED"}, ttl_seconds=3600)
        doc = fake.collections[cs.FIRESTORE_COLLECTION].docs[receipt.case_id]
        assert isinstance(doc["expires_at"], datetime)
        assert doc["expires_at"] == datetime.fromtimestamp(clock.now + 3600, UTC)
        assert "delete_token" not in doc and doc["delete_token_sha256"] == cs.hash_token(receipt.delete_token)

        got = await store.get(receipt.case_id)
        assert got is not None and got.result == {"triage": "RED"}
        assert await store.get(cs.new_case_id()) is None

        assert not await store.delete(receipt.case_id, "nope")
        assert await store.delete(receipt.case_id, receipt.delete_token)
        assert await store.get(receipt.case_id) is None

        later = await store.save({"a": 1}, ttl_seconds=10)
        clock.now += 11
        assert await store.get(later.case_id) is None  # expired even before TTL cleanup
        assert later.case_id not in fake.collections[cs.FIRESTORE_COLLECTION].docs  # and deleted on read

    asyncio.run(scenario())


def test_firestore_client_kwargs_use_adc_without_key(monkeypatch):
    monkeypatch.delenv("FIRESTORE_CREDENTIALS_JSON", raising=False)
    monkeypatch.setenv("GOOGLE_CLOUD_PROJECT", "demo-project")
    assert cs.firestore_client_kwargs() == {"project": "demo-project"}


def test_firestore_client_kwargs_load_service_account_key(monkeypatch):
    from google.oauth2 import service_account

    captured = {}

    def fake_from_info(info):
        captured.update(info)
        return "creds"

    monkeypatch.setattr(service_account.Credentials, "from_service_account_info", staticmethod(fake_from_info))
    monkeypatch.delenv("GOOGLE_CLOUD_PROJECT", raising=False)
    monkeypatch.setenv("FIRESTORE_CREDENTIALS_JSON", '{"type": "service_account", "project_id": "key-project"}')
    assert cs.firestore_client_kwargs() == {"project": "key-project", "credentials": "creds"}
    assert captured["type"] == "service_account"


def test_build_case_store_defaults_to_memory(monkeypatch):
    monkeypatch.delenv("CASE_STORE", raising=False)
    assert cs.build_case_store().backend == "memory"


@pytest.mark.parametrize(
    ("value", "expected"),
    [(None, 86_400), ("2", 7_200), ("0", 300), ("9999", cs.MAX_TTL_SECONDS), ("abc", 86_400)],
)
def test_ttl_from_env_is_clamped(monkeypatch, value, expected):
    if value is None:
        monkeypatch.delenv("CASE_TTL_HOURS", raising=False)
    else:
        monkeypatch.setenv("CASE_TTL_HOURS", value)
    assert cs.ttl_seconds_from_env() == expected


# --------------------------------------------------------------------------- API


def _confirm_payload(monkeypatch) -> dict:
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    analyzed = client.post("/api/analyze", data={"demo_case_id": "en_polypharmacy", "language": "en"}).json()
    return {
        "analysis_id": analyzed["analysis_id"],
        "confirmation_token": analyzed["confirmation_token"],
        "user_confirmed": True,
        "language": "en",
        "extracted": analyzed["extracted"],
    }


def test_health_reports_opt_in_storage():
    body = client.get("/health").json()
    assert body["storage"] in {"memory", "firestore"}
    assert body["storage_mode"] == "opt-in, expiring"


def test_save_open_and_delete_case_via_api(monkeypatch):
    saved = client.post("/api/cases", json=_confirm_payload(monkeypatch))
    assert saved.status_code == 201
    receipt = saved.json()
    assert cs.is_valid_case_id(receipt["case_id"])
    assert receipt["expires_at_utc"].endswith("Z")

    opened = client.get(f"/api/cases/{receipt['case_id']}")
    assert opened.status_code == 200
    result = opened.json()["result"]
    assert result["confirmed"] is True
    assert result["red_flag_alerts"], "server-rebuilt verified output is stored, including alerts"
    assert opened.headers["Cache-Control"].startswith("no-store")

    wrong = client.delete(f"/api/cases/{receipt['case_id']}", headers={"X-Delete-Token": "x"})
    assert wrong.status_code == 404
    ok = client.delete(f"/api/cases/{receipt['case_id']}", headers={"X-Delete-Token": receipt["delete_token"]})
    assert ok.status_code == 204
    assert client.get(f"/api/cases/{receipt['case_id']}").status_code == 404


def test_save_requires_human_confirmation_and_valid_token(monkeypatch):
    payload = _confirm_payload(monkeypatch)
    assert client.post("/api/cases", json={**payload, "user_confirmed": False}).status_code == 400
    assert client.post("/api/cases", json={**payload, "confirmation_token": "0" * 64}).status_code == 403


def test_invalid_case_ids_are_rejected_without_lookup():
    assert client.get("/api/cases/not-a-real-id").status_code == 404
    assert client.delete("/api/cases/not-a-real-id", headers={"X-Delete-Token": "t"}).status_code == 404


def test_save_returns_503_when_backend_fails(monkeypatch):
    from app.routes import cases as cases_routes

    class BrokenStore:
        backend = "memory"

        async def save(self, *_args, **_kwargs):
            raise RuntimeError("down")

    monkeypatch.setattr(cases_routes, "case_store", BrokenStore())
    assert client.post("/api/cases", json=_confirm_payload(monkeypatch)).status_code == 503
