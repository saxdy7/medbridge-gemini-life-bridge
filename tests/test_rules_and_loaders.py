"""Direct unit tests for app/rules/* (context, interactions, red_flags), locale tables, and demo-case loader."""

from __future__ import annotations

import pytest

from app.demo_cases import get_demo_case, get_fallback_auditor_result, list_demo_cases_public, load_demo_cases
from app.locales import (
    ALERT_TEXT,
    DEMO_AUDIT_SUMMARIES,
    DISCLAIMERS,
    LANGUAGES,
    SBAR_TEMPLATES,
    STATELESS_NOTICES,
    load_all_locales,
    load_locale,
)
from app.rules.context import alert_text, apply_rules, build_context
from app.rules.interactions import (
    DRUG_INTERACTION_RULES,
    _rule_bleeding_risk,
    _rule_clopidogrel_ppi,
    _rule_duplicate_nsaid,
    _rule_duplicate_paracetamol,
    _rule_metformin_renal,
    _rule_nitrate_pde5,
    _rule_ssri_tramadol,
    _rule_triple_whammy,
    check_allergy_conflicts,
)
from app.rules.red_flags import (
    RED_FLAG_RULES,
    _flag_acute_coronary,
    _flag_anaphylaxis,
    _flag_blood_pressure,
    _flag_high_fever,
    _flag_hypoxia,
    _flag_stroke,
)
from app.safety_engine import run_safety_engine, verify_quote_grounding
from app.schemas import AllergyItem, ExtractedMedicalData, MedicationItem, SymptomItem, VitalOrLabItem


def _med(name: str, generic: str = "") -> MedicationItem:
    return MedicationItem(name=name, generic_name=generic, source_quote=name)


class TestRuleContext:
    def test_build_context_normalizes_drugs_and_populates_properties(self):
        extracted = ExtractedMedicalData(
            medications=[
                _med("Warf 5mg"),
                _med("Ecosprin 75mg"),
                _med("Brufen 400mg"),
                _med("Ibuprofen 200mg"),
            ],
            chief_complaint="Knee pain",
            symptoms=[SymptomItem(description="Dizziness", source_quote="dizziness")],
        )
        ctx = build_context(extracted, raw_text="BP 130/80", language="en")
        assert ctx.active_anticoags == {"warfarin"}
        assert ctx.active_nsaids == {"ibuprofen"}
        assert ctx.has_aspirin is True
        assert len(ctx.normalized_meds) == 4
        assert extracted.medications[0].generic_name == "warfarin"
        assert "bp 130/80" in ctx.combined_l
        assert "dizziness" in ctx.combined_l

        evidence = ctx.ev({"warfarin", "ibuprofen"})
        assert "Warf 5mg (warfarin)" in evidence
        assert "Brufen 400mg (ibuprofen)" in evidence
        # Brand already contains generic name -> should not duplicate "(ibuprofen)"
        assert "Ibuprofen 200mg" in evidence

    def test_alert_text_localizes_and_falls_back_to_english(self):
        en = alert_text("en", "stroke")
        hi = alert_text("hi", "stroke")
        fallback = alert_text("xx", "stroke")  # type: ignore[arg-type]
        assert en["title"] != hi["title"]
        assert fallback == en

    def test_apply_rules_concatenates_in_order(self):
        extracted = ExtractedMedicalData(medications=[_med("Warf 5mg"), _med("Ecosprin 75mg")])
        ctx = build_context(extracted, raw_text="", language="en")
        alerts = apply_rules(DRUG_INTERACTION_RULES, ctx)
        assert len(alerts) == 1
        assert alerts[0].severity == "CRITICAL"


class TestInteractionRulesDirect:
    def test_bleeding_risk_rule(self):
        ctx = build_context(ExtractedMedicalData(medications=[_med("Acitrom 2mg"), _med("Voveran 50mg")]), "", "en")
        alerts = _rule_bleeding_risk(ctx)
        assert len(alerts) == 1 and alerts[0].severity == "CRITICAL"

    def test_nitrate_pde5_rule(self):
        ctx = build_context(ExtractedMedicalData(medications=[_med("Monotrate"), _med("Cialis")]), "", "en")
        alerts = _rule_nitrate_pde5(ctx)
        assert len(alerts) == 1 and alerts[0].severity == "CRITICAL"

    def test_clopidogrel_ppi_rule_ignores_pantoprazole(self):
        bad_ctx = build_context(ExtractedMedicalData(medications=[_med("Plavix"), _med("Nexium")]), "", "en")
        assert len(_rule_clopidogrel_ppi(bad_ctx)) == 1
        safe_ctx = build_context(ExtractedMedicalData(medications=[_med("Plavix"), _med("Pantocid")]), "", "en")
        assert _rule_clopidogrel_ppi(safe_ctx) == []

    def test_duplicate_paracetamol_rule_including_combiflam(self):
        ctx = build_context(ExtractedMedicalData(medications=[_med("Dolo 650"), _med("Combiflam")]), "", "en")
        alerts = _rule_duplicate_paracetamol(ctx)
        assert len(alerts) == 1 and alerts[0].category == "DUPLICATE_THERAPY"

    def test_duplicate_nsaid_rule_variants(self):
        two_nsaids = build_context(ExtractedMedicalData(medications=[_med("Brufen"), _med("Voveran")]), "", "en")
        assert len(_rule_duplicate_nsaid(two_nsaids)) == 1

        aspirin_plus_nsaid = build_context(
            ExtractedMedicalData(medications=[_med("Ecosprin"), _med("Brufen")]), "", "en"
        )
        assert len(_rule_duplicate_nsaid(aspirin_plus_nsaid)) == 1

        # When anticoagulant is also present, DDI-1 handles bleeding risk without duplicate NSAID noise for 1 NSAID
        with_anticoag = build_context(
            ExtractedMedicalData(medications=[_med("Warf"), _med("Ecosprin"), _med("Brufen")]), "", "en"
        )
        assert _rule_duplicate_nsaid(with_anticoag) == []

    def test_triple_whammy_rule(self):
        ctx = build_context(
            ExtractedMedicalData(medications=[_med("Telma 40mg"), _med("Brufen 400mg"), _med("Lasix 40mg")]),
            "",
            "en",
        )
        alerts = _rule_triple_whammy(ctx)
        assert len(alerts) == 1 and alerts[0].severity == "HIGH"

    def test_ssri_tramadol_rule(self):
        ctx = build_context(ExtractedMedicalData(medications=[_med("Nexito 10mg"), _med("Ultracet")]), "", "en")
        alerts = _rule_ssri_tramadol(ctx)
        assert len(alerts) == 1 and alerts[0].severity == "HIGH"

    def test_metformin_renal_threshold_boundary(self):
        safe = ExtractedMedicalData(
            medications=[_med("Glycomet 500mg")],
            vitals_and_labs=[VitalOrLabItem(name="Creatinine", value="1.4", unit="mg/dL", source_quote="1.4")],
        )
        assert _rule_metformin_renal(build_context(safe, "", "en")) == []

        high = ExtractedMedicalData(
            medications=[_med("Glycomet 500mg")],
            vitals_and_labs=[VitalOrLabItem(name="Creatinine", value="1.5", unit="mg/dL", source_quote="1.5")],
        )
        alerts = _rule_metformin_renal(build_context(high, "", "en"))
        assert len(alerts) == 1 and alerts[0].category == "RENAL_CONTRAINDICATION"

    def test_allergy_cross_reactivity_nsaid_and_direct_match(self):
        nsaid_allergy = ExtractedMedicalData(
            medications=[_med("Brufen 400mg")],
            allergies=[AllergyItem(substance="Aspirin", reaction="wheezing", source_quote="Aspirin allergy")],
        )
        alerts = check_allergy_conflicts(build_context(nsaid_allergy, "", "en"))
        assert len(alerts) == 1 and alerts[0].severity == "CRITICAL"

        direct = ExtractedMedicalData(
            medications=[_med("Atorva 20mg")],
            allergies=[AllergyItem(substance="Atorvastatin", reaction="myalgia", source_quote="Atorvastatin")],
        )
        direct_alerts = check_allergy_conflicts(build_context(direct, "", "en"))
        assert len(direct_alerts) == 1

        clean = ExtractedMedicalData(
            medications=[_med("Crocin 500mg")],
            allergies=[AllergyItem(substance="Penicillin", reaction="rash", source_quote="Penicillin")],
        )
        assert check_allergy_conflicts(build_context(clean, "", "en")) == []


class TestRedFlagRulesDirect:
    def test_acute_coronary_with_and_without_radiation(self):
        plain = build_context(ExtractedMedicalData(), "chest tightness since 10 min", "en")
        alerts_plain = _flag_acute_coronary(plain)
        assert len(alerts_plain) == 1 and len(alerts_plain[0].matched_evidence) == 1

        with_rad = build_context(ExtractedMedicalData(), "chest pain radiating to left arm with sweating", "en")
        alerts_rad = _flag_acute_coronary(with_rad)
        assert len(alerts_rad) == 1 and len(alerts_rad[0].matched_evidence) == 2

    @pytest.mark.parametrize("phrase", ["facial droop and slurred speech", "चेहरा टेढ़ा और लकवा", "ముఖం వంకర పక్షవాతం"])
    def test_stroke_multilingual(self, phrase: str):
        alerts = _flag_stroke(build_context(ExtractedMedicalData(), phrase, "en"))
        assert len(alerts) == 1 and alerts[0].severity == "CRITICAL"

    @pytest.mark.parametrize("phrase", ["tongue swelling and stridor", "गले में सूजन", "గొంతు వాపు"])
    def test_anaphylaxis_multilingual(self, phrase: str):
        alerts = _flag_anaphylaxis(build_context(ExtractedMedicalData(), phrase, "en"))
        assert len(alerts) == 1 and alerts[0].severity == "CRITICAL"

    def test_hypoxia_spo2_threshold_and_dyspnea(self):
        normal = build_context(
            ExtractedMedicalData(
                vitals_and_labs=[VitalOrLabItem(name="SpO2", value="96", unit="%", source_quote="96")]
            ),
            "",
            "en",
        )
        assert _flag_hypoxia(normal) == []

        low = build_context(
            ExtractedMedicalData(
                vitals_and_labs=[VitalOrLabItem(name="SpO2", value="91", unit="%", source_quote="91")]
            ),
            "",
            "en",
        )
        alerts = _flag_hypoxia(low)
        assert len(alerts) == 1 and alerts[0].category == "RED_FLAG_VITAL"

        dyspnea = build_context(ExtractedMedicalData(), "patient is gasping and can't breathe", "en")
        alerts_d = _flag_hypoxia(dyspnea)
        assert len(alerts_d) == 1 and alerts_d[0].category == "RED_FLAG_SYMPTOM"

    def test_blood_pressure_crisis_hypotension_and_normal(self):
        normal = build_context(ExtractedMedicalData(), "BP 122/78", "en")
        assert _flag_blood_pressure(normal) == []

        crisis = build_context(ExtractedMedicalData(), "BP 180/110", "en")
        assert len(_flag_blood_pressure(crisis)) == 1

        shock = build_context(ExtractedMedicalData(), "BP 86/54", "en")
        assert len(_flag_blood_pressure(shock)) == 1

    def test_high_fever_fahrenheit_and_celsius(self):
        normal = build_context(
            ExtractedMedicalData(
                vitals_and_labs=[VitalOrLabItem(name="Temp", value="98.6", unit="F", source_quote="98.6")]
            ),
            "",
            "en",
        )
        assert _flag_high_fever(normal) == []

        high_c = build_context(
            ExtractedMedicalData(
                vitals_and_labs=[VitalOrLabItem(name="Temperature", value="39.8", unit="C", source_quote="39.8C")]
            ),
            "",
            "en",
        )
        alerts = _flag_high_fever(high_c)
        assert len(alerts) == 1 and alerts[0].severity == "HIGH"

    def test_red_flag_rules_registry_is_complete(self):
        assert len(RED_FLAG_RULES) == 6
        assert len(DRUG_INTERACTION_RULES) == 8


class TestDemoCaseAndLocaleLoaders:
    def test_demo_cases_public_list_and_lookup(self):
        cases = list_demo_cases_public()
        assert len(cases) == 3
        for item in cases:
            assert set(item.keys()) == {"id", "language", "title", "subtitle", "input_text", "input_type"}
            full = get_demo_case(item["id"])
            assert full is not None
            extracted = full["fallback_extracted"].model_copy(deep=True)
            grounding = verify_quote_grounding(extracted, source_text=full["input_text"], has_attachments=False)
            assert grounding.total_facts > 0
            safety = run_safety_engine(extracted, raw_text=full["input_text"], language=item["language"])
            assert safety.triage_level == "RED_IMMEDIATE"
        assert get_demo_case("does_not_exist") is None

    @pytest.mark.parametrize("lang", list(LANGUAGES))
    def test_fallback_auditor_and_sbar_templates_for_every_language(self, lang: str):
        auditor = get_fallback_auditor_result("en_polypharmacy", lang)  # type: ignore[arg-type]
        assert auditor.passed is True
        assert 0 <= auditor.trust_score <= 100
        assert auditor.summary == DEMO_AUDIT_SUMMARIES[lang]
        assert DISCLAIMERS[lang].strip()
        assert STATELESS_NOTICES[lang].strip()
        assert len(SBAR_TEMPLATES[lang]) == len(SBAR_TEMPLATES["en"]) == 4
        assert all(isinstance(part, str) and part.strip() for part in SBAR_TEMPLATES[lang])
        assert len(ALERT_TEXT) >= 14

    def test_locale_json_loader_caching_and_key_parity(self):
        bundles = load_all_locales()
        assert set(bundles.keys()) == set(LANGUAGES)
        en_alert_keys = set(bundles["en"].alerts.keys())
        for lang in LANGUAGES:
            bundle = load_locale(lang)
            assert bundle is bundles[lang]
            assert set(bundle.alerts.keys()) == en_alert_keys
            assert bundle.disclaimer.strip()
            assert bundle.stateless_notice.strip()

    def test_demo_cases_json_loader_cached_and_typed(self):
        loaded = load_demo_cases()
        assert loaded is load_demo_cases()
        assert set(loaded.keys()) == {"en_polypharmacy", "hi_chest_pain", "te_allergy_lab"}
