"""Three built-in 1-click multilingual clinical demo cases loaded from ``app/data/demo_cases.json``."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any, TypedDict, cast

from app.locales import DEMO_AUDIT_SUMMARIES
from app.schemas import AuditorResult, ExtractedMedicalData, SupportedLanguage

_DATA_PATH = Path(__file__).resolve().parent / "data" / "demo_cases.json"


class DemoCase(TypedDict):
    """A built-in scenario: public metadata, the raw input and its offline (no-API-key) extraction."""

    id: str
    language: SupportedLanguage
    title: str
    subtitle: str
    input_type: str
    input_text: str
    fallback_extracted: ExtractedMedicalData


@lru_cache(maxsize=1)
def _load_raw_records() -> tuple[dict[str, Any], ...]:
    raw_list: list[dict[str, Any]] = json.loads(_DATA_PATH.read_text(encoding="utf-8"))
    return tuple(raw_list)


@lru_cache(maxsize=1)
def load_demo_cases() -> dict[str, DemoCase]:
    """Load, validate and cache all built-in clinical demo scenarios from JSON."""
    cases: dict[str, DemoCase] = {}
    for rec in _load_raw_records():
        case_id = str(rec["id"])
        cases[case_id] = DemoCase(
            id=case_id,
            language=cast(SupportedLanguage, rec["language"]),
            title=str(rec["title"]),
            subtitle=str(rec["subtitle"]),
            input_type=str(rec["input_type"]),
            input_text=str(rec["input_text"]),
            fallback_extracted=ExtractedMedicalData.model_validate(rec["fallback_extracted"]),
        )
    return cases


@lru_cache(maxsize=1)
def _load_missing_info_map() -> dict[str, list[str]]:
    return {str(rec["id"]): [str(item) for item in rec.get("missing_critical_info", [])] for rec in _load_raw_records()}


DEMO_CASES: dict[str, DemoCase] = load_demo_cases()


def list_demo_cases_public() -> list[dict[str, str]]:
    """Return public metadata for GET /api/demo-cases."""
    return [
        {
            "id": case["id"],
            "language": case["language"],
            "title": case["title"],
            "subtitle": case["subtitle"],
            "input_text": case["input_text"],
            "input_type": case["input_type"],
        }
        for case in load_demo_cases().values()
    ]


def get_demo_case(demo_case_id: str) -> DemoCase | None:
    """Look up a built-in demo case by id."""
    return load_demo_cases().get(demo_case_id)


def get_fallback_auditor_result(demo_case_id: str, language: SupportedLanguage) -> AuditorResult:
    """Return a realistic Layer 3 auditor summary for offline demo fallback mode."""
    missing = _load_missing_info_map().get(demo_case_id, ["Verify last medication dose times"])
    return AuditorResult(
        passed=True,
        trust_score=93,
        summary=DEMO_AUDIT_SUMMARIES.get(language, DEMO_AUDIT_SUMMARIES["en"]),
        discrepancies=[],
        missing_critical_info=list(missing),
    )


__all__ = [
    "DEMO_CASES",
    "DemoCase",
    "get_demo_case",
    "get_fallback_auditor_result",
    "list_demo_cases_public",
    "load_demo_cases",
]
