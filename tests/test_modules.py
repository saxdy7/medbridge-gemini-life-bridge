"""Unit tests for the small focused modules split out of app.main."""

from __future__ import annotations

import asyncio
import io

import pytest
from fastapi import HTTPException, UploadFile
from starlette.datastructures import Headers
from starlette.requests import Request

from app.config import MAX_FILE_BYTES, MAX_FILES
from app.handoff import build_checklist, normalize_language, utc_iso
from app.safety_engine import run_safety_engine
from app.schemas import AllergyItem, ExtractedMedicalData, MedicationItem, VitalOrLabItem
from app.security import (
    SlidingWindowRateLimiter,
    client_ip,
    sign_confirmation_token,
    verify_confirmation_token,
)
from app.uploads import collect_attachments, normalize_mime, read_and_validate_upload


def _request(headers: dict[str, str], peer: tuple[str, int] | None = ("10.0.0.9", 1234)) -> Request:
    scope = {
        "type": "http",
        "method": "GET",
        "path": "/",
        "headers": Headers(headers).raw,
        "client": peer,
    }
    return Request(scope)


def _upload(name: str, data: bytes, content_type: str) -> UploadFile:
    return UploadFile(file=io.BytesIO(data), filename=name, headers=Headers({"content-type": content_type}))


@pytest.mark.parametrize(("raw", "expected"), [("te", "te"), ("gu", "gu"), ("fr", "en"), (None, "en"), ("", "en")])
def test_normalize_language(raw, expected):
    assert normalize_language(raw) == expected


def test_utc_iso_formats_epoch():
    assert utc_iso(0) == "1970-01-01T00:00:00Z"


def test_client_ip_prefers_first_forwarded_hop():
    assert client_ip(_request({"x-forwarded-for": "203.0.113.7, 10.1.1.1"})) == "203.0.113.7"
    assert client_ip(_request({})) == "10.0.0.9"
    assert client_ip(_request({}, peer=None)) == "unknown"


def test_rate_limiter_blocks_then_resets():
    limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60)
    assert limiter.allow("ip") and limiter.allow("ip")
    assert not limiter.allow("ip")
    assert limiter.allow("other-ip")
    limiter.reset()
    assert limiter.allow("ip")


def test_confirmation_token_is_bound_to_analysis_id():
    token = sign_confirmation_token("analysis-1")
    assert verify_confirmation_token("analysis-1", f"  {token} ")
    assert not verify_confirmation_token("analysis-2", token)
    assert not verify_confirmation_token("analysis-1", "")


@pytest.mark.parametrize(
    ("raw", "expected"),
    [("image/PNG; charset=binary", "image/png"), (None, ""), ("", ""), ("audio/webm", "audio/webm")],
)
def test_normalize_mime(raw, expected):
    assert normalize_mime(raw) == expected


def test_upload_validation_accepts_rejects_and_limits():
    ok = asyncio.run(read_and_validate_upload(_upload("rx.png", b"\x89PNG", "image/png"), "file #1"))
    assert ok == (b"\x89PNG", "image/png", "rx.png")
    assert asyncio.run(read_and_validate_upload(_upload("empty.png", b"", "image/png"), "file #1")) is None
    with pytest.raises(HTTPException) as bad_type:
        asyncio.run(read_and_validate_upload(_upload("x.exe", b"MZ", "application/x-msdownload"), "file #1"))
    assert bad_type.value.status_code == 400
    with pytest.raises(HTTPException) as too_big:
        asyncio.run(read_and_validate_upload(_upload("big.pdf", b"0" * (MAX_FILE_BYTES + 1), "application/pdf"), "f"))
    assert too_big.value.status_code == 413


def test_collect_attachments_enforces_file_count_and_adds_audio():
    files = [_upload(f"{i}.png", b"img", "image/png") for i in range(MAX_FILES + 1)]
    with pytest.raises(HTTPException):
        asyncio.run(collect_attachments(files, None))
    attachments = asyncio.run(collect_attachments(files[:1], _upload("note.webm", b"voice", "audio/webm")))
    assert [mime for _, mime, _ in attachments] == ["image/png", "audio/webm"]


def test_checklist_orders_alerts_first_and_numbers_items():
    extracted = ExtractedMedicalData(
        allergies=[
            AllergyItem(substance="Penicillin", reaction="hives", severity="CRITICAL", source_quote="penicillin")
        ],
        medications=[MedicationItem(name="Augmentin", generic_name="amoxicillin", dose="625mg", source_quote="Aug")],
        vitals_and_labs=[VitalOrLabItem(name="SpO2", value="88", unit="%", flag="critical", source_quote="88")],
    )
    safety = run_safety_engine(extracted, raw_text="", language="en")
    items = build_checklist(extracted, safety)

    assert [item.id for item in items] == [f"chk-{n}" for n in range(1, len(items) + 1)]
    assert items[0].category == "ALERT"
    assert {item.category for item in items} >= {"ALLERGY", "MEDICATION", "VITAL_LAB"}
    assert any(item.item == "Augmentin (amoxicillin)" for item in items)
    assert next(item for item in items if item.category == "VITAL_LAB").priority == "CRITICAL"


def test_cloud_logging_formatter_emits_structured_json_without_exception_text():
    import json
    import logging

    from app.config import CloudLoggingFormatter

    try:
        raise ValueError("patient Ramesh, warfarin 5mg")  # must never reach the log line
    except ValueError:
        import sys

        record = logging.LogRecord(
            "medbridge", logging.ERROR, __file__, 7, "Gemini failed: %s", ("Timeout",), sys.exc_info()
        )
    entry = json.loads(CloudLoggingFormatter().format(record))
    assert entry["severity"] == "ERROR"
    assert entry["message"] == "Gemini failed: Timeout"
    assert entry["error_type"] == "ValueError"
    assert "warfarin" not in json.dumps(entry)
    assert entry["logging.googleapis.com/sourceLocation"]["line"] == 7


def test_configure_logging_switches_to_json(monkeypatch):
    import logging

    from app.config import CloudLoggingFormatter, configure_logging

    monkeypatch.setenv("LOG_FORMAT", "json")
    configure_logging()
    assert isinstance(logging.getLogger().handlers[0].formatter, CloudLoggingFormatter)
    monkeypatch.setenv("LOG_FORMAT", "text")
    configure_logging()
    assert not isinstance(logging.getLogger().handlers[0].formatter, CloudLoggingFormatter)
