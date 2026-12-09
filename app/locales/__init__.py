"""Localised clinical copy and alert text loaded from per-language JSON bundles.

Each language lives in ``app/locales/<lang>.json`` and is parsed once via ``functools.lru_cache``.
All public constants (``ALERT_TEXT``, ``LANGUAGES``, ``DISCLAIMERS``, ``STATELESS_NOTICES``,
``SBAR_TEMPLATES``, ``DEMO_AUDIT_SUMMARIES``, ``SCRIPT_RANGES``, ``MARATHI_MARKERS``) preserve the
exact module API consumed across ``app/`` and ``tests/``.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

LANGUAGE_ORDER: tuple[str, ...] = ("en", "hi", "te", "ta", "kn", "ml", "mr", "bn", "gu")

# Unicode script blocks used for lightweight input-language detection (Marathi shares Devanagari with Hindi).
SCRIPT_RANGES: tuple[tuple[str, str], ...] = (
    ("te", r"[\u0C00-\u0C7F]"),
    ("ta", r"[\u0B80-\u0BFF]"),
    ("kn", r"[\u0C80-\u0CFF]"),
    ("ml", r"[\u0D00-\u0D7F]"),
    ("bn", r"[\u0980-\u09FF]"),
    ("gu", r"[\u0A80-\u0AFF]"),
    ("hi", r"[\u0900-\u097F]"),
)
MARATHI_MARKERS: tuple[str, ...] = ("आहे", "नाही", "आणि", "होते", "त्याला", "तिला")

_LOCALES_DIR = Path(__file__).resolve().parent


@dataclass(frozen=True)
class LocaleBundle:
    """Typed container for one language's clinical strings and alert templates."""

    code: str
    english_name: str
    native_name: str
    disclaimer: str
    stateless_notice: str
    demo_audit_summary: str
    sbar_template: tuple[str, str, str, str]
    alerts: dict[str, tuple[str, str, str]]


def _parse_bundle(raw: dict[str, Any]) -> LocaleBundle:
    sbar_raw = raw["sbar_template"]
    sbar: tuple[str, str, str, str] = (
        str(sbar_raw[0]),
        str(sbar_raw[1]),
        str(sbar_raw[2]),
        str(sbar_raw[3]),
    )
    alerts: dict[str, tuple[str, str, str]] = {
        str(key): (str(val[0]), str(val[1]), str(val[2])) for key, val in raw["alerts"].items()
    }
    return LocaleBundle(
        code=str(raw["code"]),
        english_name=str(raw["english_name"]),
        native_name=str(raw["native_name"]),
        disclaimer=str(raw["disclaimer"]),
        stateless_notice=str(raw["stateless_notice"]),
        demo_audit_summary=str(raw["demo_audit_summary"]),
        sbar_template=sbar,
        alerts=alerts,
    )


@lru_cache(maxsize=16)
def load_locale(language: str) -> LocaleBundle:
    """Load and cache one language's JSON bundle, falling back to English for unknown codes."""
    code = language if language in LANGUAGE_ORDER else "en"
    path = _LOCALES_DIR / f"{code}.json"
    raw: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
    return _parse_bundle(raw)


@lru_cache(maxsize=1)
def load_all_locales() -> dict[str, LocaleBundle]:
    """Load and cache all supported language bundles in UI display order."""
    return {code: load_locale(code) for code in LANGUAGE_ORDER}


_BUNDLES = load_all_locales()

LANGUAGES: dict[str, tuple[str, str]] = {
    code: (bundle.english_name, bundle.native_name) for code, bundle in _BUNDLES.items()
}
DISCLAIMERS: dict[str, str] = {code: bundle.disclaimer for code, bundle in _BUNDLES.items()}
STATELESS_NOTICES: dict[str, str] = {code: bundle.stateless_notice for code, bundle in _BUNDLES.items()}
SBAR_TEMPLATES: dict[str, tuple[str, str, str, str]] = {code: bundle.sbar_template for code, bundle in _BUNDLES.items()}
DEMO_AUDIT_SUMMARIES: dict[str, str] = {code: bundle.demo_audit_summary for code, bundle in _BUNDLES.items()}

ALERT_TEXT: dict[str, dict[str, tuple[str, str, str]]] = {}
for _code, _bundle in _BUNDLES.items():
    for _alert_key, _triple in _bundle.alerts.items():
        ALERT_TEXT.setdefault(_alert_key, {})[_code] = _triple


__all__ = [
    "ALERT_TEXT",
    "DEMO_AUDIT_SUMMARIES",
    "DISCLAIMERS",
    "LANGUAGES",
    "LANGUAGE_ORDER",
    "MARATHI_MARKERS",
    "SBAR_TEMPLATES",
    "SCRIPT_RANGES",
    "STATELESS_NOTICES",
    "LocaleBundle",
    "load_all_locales",
    "load_locale",
]
