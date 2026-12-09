"""Layer 4: the deterministic clinical safety engine (pure Python, no LLM).

- Drug-drug interaction and duplicate-therapy rules
- Allergy cross-reactivity checks
- Renal contraindications (e.g. metformin with raised creatinine)
- Multilingual (English, Hindi/Hinglish, Telugu) red-flag symptom and vital-sign detection

The rules live in app.rules (context, interactions, red_flags); the brand-to-generic catalogue in
app.drug_catalog, Layer 2 quote grounding in app.grounding and vital-sign parsers in app.vitals.
Grounding and drug normalisation are re-exported here so existing imports keep working.
"""

from __future__ import annotations

from app.drug_catalog import normalize_medication_name
from app.grounding import quote_appears_in_source, verify_quote_grounding
from app.rules.context import apply_rules, build_context
from app.rules.interactions import DRUG_INTERACTION_RULES, check_allergy_conflicts
from app.rules.red_flags import RED_FLAG_RULES
from app.schemas import ClinicalAlert, ExtractedMedicalData, SafetyEngineResult, SupportedLanguage, TriageLevel


def triage_for(alerts: list[ClinicalAlert]) -> TriageLevel:
    """Overall triage: any CRITICAL alert is red, any HIGH is orange, any other alert is yellow, none is green."""
    if any(a.severity == "CRITICAL" for a in alerts):
        return "RED_IMMEDIATE"
    if any(a.severity == "HIGH" for a in alerts):
        return "ORANGE_URGENT"
    return "YELLOW_DELAYED" if alerts else "GREEN_STANDARD"


def run_safety_engine(
    extracted: ExtractedMedicalData,
    raw_text: str = "",
    language: SupportedLanguage = "en",
) -> SafetyEngineResult:
    """Layer 4: run every deterministic rule and aggregate the alerts into a triage level."""
    ctx = build_context(extracted, raw_text, language)
    drug_interactions = apply_rules(DRUG_INTERACTION_RULES, ctx)
    allergy_conflicts = check_allergy_conflicts(ctx)
    red_flags = apply_rules(RED_FLAG_RULES, ctx)
    all_alerts = drug_interactions + allergy_conflicts + red_flags

    return SafetyEngineResult(
        triage_level=triage_for(all_alerts),
        drug_interactions=drug_interactions,
        allergy_conflicts=allergy_conflicts,
        red_flags=red_flags,
        normalized_medications=ctx.normalized_meds,
        total_alerts=len(all_alerts),
        critical_count=sum(1 for a in all_alerts if a.severity == "CRITICAL"),
        high_count=sum(1 for a in all_alerts if a.severity == "HIGH"),
    )


__all__ = [
    "normalize_medication_name",
    "quote_appears_in_source",
    "run_safety_engine",
    "triage_for",
    "verify_quote_grounding",
]
