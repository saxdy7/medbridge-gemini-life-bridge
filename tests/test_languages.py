"""Every supported language must produce complete, localised output with no missing keys or broken templates."""

import string

import pytest
from fastapi.testclient import TestClient

from app.demo_cases import get_demo_case, list_demo_cases_public
from app.gemini_pipeline import LANGUAGE_NAMES, detect_input_language
from app.locales import ALERT_TEXT, DEMO_AUDIT_SUMMARIES, DISCLAIMERS, LANGUAGES, SBAR_TEMPLATES, STATELESS_NOTICES
from app.main import app
from app.safety_engine import run_safety_engine

ALL_LANGS = list(LANGUAGES)


def _fields(template: str) -> set[str]:
    return {name for _, name, _, _ in string.Formatter().parse(template) if name}


def test_nine_languages_supported():
    assert ALL_LANGS == ["en", "hi", "te", "ta", "kn", "ml", "mr", "bn", "gu"]


@pytest.mark.parametrize(
    "table", [DISCLAIMERS, STATELESS_NOTICES, SBAR_TEMPLATES, DEMO_AUDIT_SUMMARIES, LANGUAGE_NAMES]
)
def test_every_table_covers_every_language(table):
    assert set(table) == set(ALL_LANGS)


@pytest.mark.parametrize("key", sorted(ALERT_TEXT))
def test_alert_translations_complete_and_placeholders_valid(key):
    entry = ALERT_TEXT[key]
    assert set(entry) == set(ALL_LANGS)
    en_fields = set().union(*(_fields(t) for t in entry["en"]))
    for lang, texts in entry.items():
        assert len(texts) == 3 and all(t.strip() for t in texts), (key, lang)
        # A translation may drop a placeholder but must never invent one (would raise KeyError at runtime)
        assert set().union(*(_fields(t) for t in texts)) <= en_fields, (key, lang)


@pytest.mark.parametrize("lang", ALL_LANGS)
def test_safety_engine_localises_every_alert(lang):
    case = get_demo_case(list_demo_cases_public()[0]["id"])
    result = run_safety_engine(
        case["fallback_extracted"].model_copy(deep=True), raw_text=case["input_text"], language=lang
    )
    alerts = result.allergy_conflicts + result.drug_interactions + result.red_flags
    assert alerts
    if lang != "en":
        english = {t for e in ALERT_TEXT.values() for t in e["en"]}
        assert all(a.title not in english for a in alerts)


@pytest.mark.parametrize("lang", ALL_LANGS)
def test_demo_analysis_end_to_end_in_every_language(lang):
    client = TestClient(app)
    demo_id = list_demo_cases_public()[0]["id"]
    resp = client.post("/api/analyze", data={"demo_case_id": demo_id, "language": lang})
    assert resp.status_code == 200
    body = resp.json()
    assert body["language"] == lang
    assert body["disclaimer"] == DISCLAIMERS[lang]


def test_unknown_language_falls_back_to_english():
    client = TestClient(app)
    demo_id = list_demo_cases_public()[0]["id"]
    resp = client.post("/api/analyze", data={"demo_case_id": demo_id, "language": "xx"})
    assert resp.status_code == 200
    assert resp.json()["language"] == "en"


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("நெஞ்சு வலி", "ta"),
        ("ಎದೆ ನೋವು", "kn"),
        ("നെഞ്ചുവേദന", "ml"),
        ("छातीत दुखत आहे", "mr"),
        ("सीने में दर्द", "hi"),
        ("বুকে ব্যথা", "bn"),
        ("છાતીમાં દુખાવો", "gu"),
        ("ఛాతీ నొప్పి", "te"),
        ("chest pain", "en"),
    ],
)
def test_script_based_language_detection(text, expected):
    assert detect_input_language(text) == expected
