"""Layer 5 outputs: build the SBAR handoff, the bedside checklist and the full confirmed response."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Final, get_args

from fastapi import HTTPException

from app.locales import SBAR_TEMPLATES, STATELESS_NOTICES
from app.qr_card import build_qr_health_card
from app.safety_engine import run_safety_engine
from app.schemas import (
    ChecklistItem,
    ClinicalAlert,
    ConfirmRequest,
    ConfirmResponse,
    ERHandoffSummary,
    ExtractedMedicalData,
    MedicationItem,
    SafetyEngineResult,
    SeverityLevel,
    SupportedLanguage,
)
from app.security import verify_confirmation_token

SEVERITY_RANK: Final[dict[str, int]] = {"CRITICAL": 0, "HIGH": 1, "MODERATE": 2, "LOW": 3, "INFO": 4}
UTC_FORMAT: Final = "%Y-%m-%dT%H:%M:%SZ"
SUPPORTED_LANGUAGES: Final[tuple[SupportedLanguage, ...]] = get_args(SupportedLanguage)


def normalize_language(lang: str | None) -> SupportedLanguage:
    """Return ``lang`` if it is supported, else English."""
    for supported in SUPPORTED_LANGUAGES:
        if supported == lang:
            return supported
    return "en"


def utc_iso(ts: float) -> str:
    """Format a Unix timestamp as an ISO-8601 UTC string (``2026-12-10T08:00:00Z``)."""
    return datetime.fromtimestamp(ts, UTC).strftime(UTC_FORMAT)


def _medication_label(med: MedicationItem) -> str:
    """Brand name plus the generic name when it adds information."""
    if med.generic_name and med.generic_name.lower() not in med.name.lower():
        return f"{med.name} ({med.generic_name})"
    return med.name


def _all_alerts(safety: SafetyEngineResult) -> list[ClinicalAlert]:
    return safety.allergy_conflicts + safety.drug_interactions + safety.red_flags


def build_er_handoff_summary(
    extracted: ExtractedMedicalData,
    safety: SafetyEngineResult,
    language: SupportedLanguage,
) -> ERHandoffSummary:
    """Build the structured SBAR ER handoff summary in the requested language."""
    meds = ", ".join(
        " ".join(part for part in (_medication_label(m), m.dose, m.frequency) if part) for m in extracted.medications
    )
    allergies = ", ".join(f"{a.substance} ({a.reaction})" if a.reaction else a.substance for a in extracted.allergies)
    conditions = ", ".join(c.name for c in extracted.conditions)
    vitals = ", ".join(f"{v.name}: {v.value}{(' ' + v.unit) if v.unit else ''}" for v in extracted.vitals_and_labs)
    symptoms = ", ".join(s.description for s in extracted.symptoms) or extracted.chief_complaint or "Not specified"

    alerts = _all_alerts(safety)
    alert_titles = "; ".join(f"[{a.severity}] {a.title}" for a in alerts) or "No critical automated alerts triggered"
    top_actions = "; ".join(dict.fromkeys(a.action for a in alerts[:3]))

    situation_t, background_t, assessment_t, default_reco = SBAR_TEMPLATES.get(language, SBAR_TEMPLATES["en"])
    situation = situation_t.format(
        name=extracted.patient_name,
        age_sex=extracted.age_sex,
        blood=extracted.blood_group,
        triage=safety.triage_level,
        complaint=extracted.chief_complaint or symptoms,
    )
    background = background_t.format(
        conditions=conditions or "None reported",
        allergies=allergies or "No known drug allergies reported",
        meds=meds or "None reported",
        vitals=vitals or "No vitals/labs recorded",
    )
    assessment = assessment_t.format(
        total=safety.total_alerts, critical=safety.critical_count, high=safety.high_count, alerts=alert_titles
    )
    recommendation = top_actions or default_reco

    plain_text = (
        f"MEDBRIDGE ER HANDOFF (SBAR) — TRIAGE: {safety.triage_level}\n"
        f"S (Situation): {situation}\n"
        f"B (Background): {background}\n"
        f"A (Assessment): {assessment}\n"
        f"R (Recommendation): {recommendation}"
    )
    return ERHandoffSummary(
        triage_level=safety.triage_level,
        situation=situation,
        background=background,
        assessment=assessment,
        recommendation=recommendation,
        plain_text=plain_text,
    )


def _vital_priority(flag: str) -> SeverityLevel:
    if flag == "CRITICAL":
        return "CRITICAL"
    return "HIGH" if flag in ("HIGH", "LOW") else "INFO"


def build_checklist(extracted: ExtractedMedicalData, safety: SafetyEngineResult) -> list[ChecklistItem]:
    """Build the bedside checklist: automated alerts first, then allergies, medications and abnormal vitals."""
    items: list[ChecklistItem] = [
        ChecklistItem(
            id="",
            category="ALERT",
            priority=alert.severity,
            item=alert.title,
            detail=alert.action,
            source_quote=", ".join(alert.matched_evidence),
        )
        for alert in _all_alerts(safety)
    ]
    items += [
        ChecklistItem(
            id="",
            category="ALLERGY",
            priority="CRITICAL" if allergy.severity.upper() == "CRITICAL" else "HIGH",
            item=f"Allergy: {allergy.substance}",
            detail=allergy.reaction or "Confirm reaction severity and avoid cross-reactive drugs.",
            source_quote=allergy.source_quote,
        )
        for allergy in extracted.allergies
    ]
    items += [
        ChecklistItem(
            id="",
            category="MEDICATION",
            priority="MODERATE",
            item=_medication_label(med),
            detail=" · ".join(p for p in (med.dose, med.frequency) if p) or "Verify dose & timing",
            source_quote=med.source_quote,
        )
        for med in extracted.medications
    ]
    for vital in extracted.vitals_and_labs:
        flag = (vital.flag or "NORMAL").upper()
        items.append(
            ChecklistItem(
                id="",
                category="VITAL_LAB",
                priority=_vital_priority(flag),
                item=f"{vital.name}: {vital.value} {vital.unit}".strip(),
                detail=f"Flag: {flag}",
                source_quote=vital.source_quote,
            )
        )
    for index, item in enumerate(items, start=1):
        item.id = f"chk-{index}"
    return items


def build_confirm_response(payload: ConfirmRequest) -> ConfirmResponse:
    """Enforce the Layer-5 human gate, then rebuild every verified output server-side from the confirmed facts."""
    if not payload.user_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Human confirmation (user_confirmed=true) is required before unlocking clinical outputs.",
        )
    if not verify_confirmation_token(payload.analysis_id, payload.confirmation_token):
        raise HTTPException(status_code=403, detail="Invalid or tampered confirmation_token for this analysis_id.")

    lang = normalize_language(payload.language)
    # Re-run the deterministic Layer-4 engine on the user-confirmed (possibly edited) facts.
    safety = run_safety_engine(payload.extracted, raw_text="", language=lang)
    confirmed_at_utc = datetime.now(UTC).strftime(UTC_FORMAT)

    return ConfirmResponse(
        confirmed=True,
        confirmed_at_utc=confirmed_at_utc,
        language=lang,
        er_handoff_summary=build_er_handoff_summary(payload.extracted, safety, lang),
        medication_allergy_checklist=build_checklist(payload.extracted, safety),
        red_flag_alerts=sorted(_all_alerts(safety), key=lambda a: SEVERITY_RANK.get(a.severity, len(SEVERITY_RANK))),
        qr_health_card=build_qr_health_card(payload.extracted, safety, confirmed_at_utc),
        safety_recheck=safety,
        stateless_notice=STATELESS_NOTICES[lang],
    )
