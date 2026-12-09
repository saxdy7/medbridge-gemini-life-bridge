"""Pure-Python SVG QR Emergency Health Card generator using segno (zero native deps, zero disk I/O)."""

from __future__ import annotations

import base64
import io
from typing import Dict, List

import segno

from app.schemas import ExtractedMedicalData, QRHealthCard, SafetyEngineResult


def build_qr_health_card(
    extracted: ExtractedMedicalData,
    safety: SafetyEngineResult,
    confirmed_at_utc: str,
) -> QRHealthCard:
    """Generate a compact, offline-scannable SVG QR emergency card strictly in memory."""
    allergies_list: List[str] = [
        f"{a.substance} ({a.reaction})" if a.reaction else a.substance
        for a in extracted.allergies
    ]
    meds_list: List[str] = [
        f"{m.name}" + (f" [{m.generic_name}]" if m.generic_name and m.generic_name.lower() not in m.name.lower() else "")
        + (f" {m.dose}" if m.dose else "")
        for m in extracted.medications
    ]
    all_alerts = safety.allergy_conflicts + safety.drug_interactions + safety.red_flags
    critical_alerts: List[str] = [
        f"[{a.severity}] {a.title}" for a in all_alerts if a.severity in ("CRITICAL", "HIGH")
    ][:5]

    conditions_list: List[str] = [c.name for c in extracted.conditions]
    vitals_list: List[str] = [
        f"{v.name}: {v.value}{(' ' + v.unit) if v.unit else ''}" for v in extracted.vitals_and_labs
    ]

    lines = [
        "MEDBRIDGE VERIFIED ER CARD",
        f"TRIAGE: {safety.triage_level}",
        f"PATIENT: {extracted.patient_name} ({extracted.age_sex}) | BLOOD: {extracted.blood_group}",
        f"ALLERGIES: {', '.join(allergies_list) if allergies_list else 'None reported'}",
        f"MEDS: {', '.join(meds_list[:8]) if meds_list else 'None reported'}",
    ]
    if vitals_list:
        lines.append(f"VITALS/LABS: {', '.join(vitals_list[:4])}")
    if critical_alerts:
        lines.append(f"ALERTS: {' | '.join(critical_alerts[:3])}")
    if extracted.emergency_contact:
        lines.append(f"ICE: {extracted.emergency_contact}")
    lines.append(f"VERIFIED: {confirmed_at_utc}")

    compact_payload = "\n".join(lines)
    # Keep QR payload well within scannable density (< 900 chars)
    if len(compact_payload) > 880:
        compact_payload = compact_payload[:877] + "..."

    qr = segno.make(compact_payload, error="m")
    buf = io.BytesIO()
    qr.save(buf, kind="svg", scale=5, border=2, dark="#0F172A", light="#FFFFFF", xmldecl=False)
    svg_bytes = buf.getvalue()
    b64_svg = base64.b64encode(svg_bytes).decode("ascii")
    data_uri = f"data:image/svg+xml;base64,{b64_svg}"

    card_fields: Dict[str, object] = {
        "patient_name": extracted.patient_name or "Unknown",
        "age_sex": extracted.age_sex or "Unknown",
        "blood_group": extracted.blood_group or "Unknown",
        "triage_level": safety.triage_level,
        "allergies": allergies_list,
        "medications": meds_list,
        "conditions": conditions_list,
        "vitals_and_labs": vitals_list,
        "critical_alerts": critical_alerts,
        "emergency_contact": extracted.emergency_contact or "Not provided",
        "verified_at_utc": confirmed_at_utc,
    }

    return QRHealthCard(
        qr_svg_data_uri=data_uri,
        compact_payload_text=compact_payload,
        card_fields=card_fields,
    )
