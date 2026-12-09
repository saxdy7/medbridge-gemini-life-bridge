"""Multilingual red-flag detectors: heart attack, stroke, anaphylaxis, hypoxia, BP crisis, high fever."""

from __future__ import annotations

import re

from app.rules.context import Rule, RuleContext, alert_text
from app.schemas import (
    ClinicalAlert,
)
from app.vitals import extract_bp_values, extract_spo2_values, extract_temp_f


def _flag_acute_coronary(ctx: RuleContext) -> list[ClinicalAlert]:
    """3a. Acute Coronary Syndrome / Chest Pain + Radiation/Sweating."""
    language = ctx.language
    combined_l = ctx.combined_l
    out: list[ClinicalAlert] = []
    chest_pain_patterns = [
        r"chest\s*pain",
        r"chest\s*tightness",
        r"chest\s*pressure",
        r"crushing\s*chest",
        r"सीने\s*में\s*(?:तेज\s*)?दर्द",
        r"छाती\s*में\s*दर्द",
        r"seene\s*mein\s*dard",
        r"chhati\s*mein\s*dard",
        r"ఛాతీ\s*నొప్పి",
        r"గుండె\s*నొప్పి",
        r"chaati\s*noppi",
        r"gunde\s*noppi",
    ]
    radiation_sweat_patterns = [
        r"left\s*arm",
        r"jaw",
        r"sweat",
        r"diaphoresis",
        r"clammy",
        r"बाएं\s*हाथ",
        r"बायें\s*हाथ",
        r"पसीना",
        r"baayen\s*haath",
        r"paseena",
        r"pasina",
        r"ఎడమ\s*చేయి",
        r"చెమట",
        r"edama\s*cheyi",
        r"chemata",
    ]
    has_chest_pain = any(re.search(p, combined_l) for p in chest_pain_patterns)
    has_rad_sweat = any(re.search(p, combined_l) for p in radiation_sweat_patterns)
    if has_chest_pain:
        ev = ["Chest pain / tightness detected"]
        if has_rad_sweat:
            ev.append("Associated radiation (left arm/jaw) or profuse sweating")
        out.append(
            ClinicalAlert(
                severity="CRITICAL",
                category="RED_FLAG_SYMPTOM",
                **alert_text(
                    language, "acute_coronary", radiation=" with arm/jaw radiation or sweating" if has_rad_sweat else ""
                ),
                matched_evidence=ev,
            )
        )
    return out


def _flag_stroke(ctx: RuleContext) -> list[ClinicalAlert]:
    """3b. Stroke FAST."""
    language = ctx.language
    combined_l = ctx.combined_l
    out: list[ClinicalAlert] = []
    stroke_patterns = [
        r"facial\s*droop",
        r"face\s*droop",
        r"slurred\s*speech",
        r"arm\s*weakness",
        r"one[\s-]sided\s*weakness",
        r"hemiparesis",
        r"\bstroke\b",
        r"चेहरा\s*टेढ़ा",
        r"बोलने\s*में\s*दिक्कत",
        r"लकवा",
        r"chehra\s*tedha",
        r"lakwa",
        r"ముఖం\s*వంకర",
        r"మాట\s*తడబాటు",
        r"పక్షవాతం",
        r"pakshavatam",
    ]
    if any(re.search(p, combined_l) for p in stroke_patterns):
        out.append(
            ClinicalAlert(
                severity="CRITICAL",
                category="RED_FLAG_SYMPTOM",
                **alert_text(language, "stroke"),
                matched_evidence=["FAST neurological red flag detected"],
            )
        )
    return out


def _flag_anaphylaxis(ctx: RuleContext) -> list[ClinicalAlert]:
    """3c. Anaphylaxis / Airway swelling."""
    language = ctx.language
    combined_l = ctx.combined_l
    out: list[ClinicalAlert] = []
    anaphylaxis_patterns = [
        r"throat\s*swelling",
        r"tongue\s*swelling",
        r"anaphylaxis",
        r"stridor",
        r"lips?\s*swelling",
        r"गले\s*में\s*सूजन",
        r"गला\s*बंद",
        r"gale\s*mein\s*sujan",
        r"గొంతు\s*వాపు",
        r"నాలుక\s*వాపు",
        r"gonthu\s*vaapu",
    ]
    if any(re.search(p, combined_l) for p in anaphylaxis_patterns):
        out.append(
            ClinicalAlert(
                severity="CRITICAL",
                category="RED_FLAG_SYMPTOM",
                **alert_text(language, "anaphylaxis"),
                matched_evidence=["Airway/throat swelling symptom detected"],
            )
        )
    return out


def _flag_hypoxia(ctx: RuleContext) -> list[ClinicalAlert]:
    """3d. Severe dyspnea / Hypoxia (SpO2 < 92%)."""
    language = ctx.language
    extracted = ctx.extracted
    raw_text = ctx.raw_text
    combined_l = ctx.combined_l
    out: list[ClinicalAlert] = []
    dyspnea_patterns = [
        r"severe\s*shortness\s*of\s*breath",
        r"can'?t\s*breathe",
        r"difficulty\s*breathing",
        r"gasping",
        r"breathless",
        r"सांस\s*लेने\s*में\s*(?:बहुत\s*)?दिक्कत",
        r"सांस\s*फूल",
        r"saans\s*lene\s*mein\s*dikkat",
        r"శ్వాస\s*తీసుకోవడంలో\s*ఇబ్బంది",
        r"ఊపిరి\s*ఆడటం\s*లేదు",
        r"oopiri\s*aadatam\s*ledu",
    ]
    spo2_vals = extract_spo2_values(extracted, raw_text)
    low_spo2 = [(v, ev) for v, ev in spo2_vals if v < 92]
    has_dyspnea = any(re.search(p, combined_l) for p in dyspnea_patterns)
    if low_spo2 or has_dyspnea:
        ev = [e for _, e in low_spo2]
        if has_dyspnea:
            ev.append("Severe dyspnea / breathing difficulty reported")
        out.append(
            ClinicalAlert(
                severity="CRITICAL",
                category="RED_FLAG_VITAL" if low_spo2 else "RED_FLAG_SYMPTOM",
                **alert_text(language, "hypoxia"),
                matched_evidence=ev,
            )
        )
    return out


def _flag_blood_pressure(ctx: RuleContext) -> list[ClinicalAlert]:
    """3e. Blood Pressure red flags: Hypertensive crisis (>=180/120) or Hypotension (<90/60)."""
    language = ctx.language
    extracted = ctx.extracted
    raw_text = ctx.raw_text
    out: list[ClinicalAlert] = []
    for sbp, dbp, ev in extract_bp_values(extracted, raw_text):
        if sbp >= 180 or dbp >= 120:
            out.append(
                ClinicalAlert(
                    severity="CRITICAL",
                    category="RED_FLAG_VITAL",
                    **alert_text(language, "hypertensive_crisis", sbp=sbp, dbp=dbp),
                    matched_evidence=[ev],
                )
            )
        elif sbp < 90 or dbp < 60:
            out.append(
                ClinicalAlert(
                    severity="CRITICAL",
                    category="RED_FLAG_VITAL",
                    **alert_text(language, "hypotension", sbp=sbp, dbp=dbp),
                    matched_evidence=[ev],
                )
            )
    return out


def _flag_high_fever(ctx: RuleContext) -> list[ClinicalAlert]:
    """3f. Severe fever (>= 103°F)."""
    language = ctx.language
    extracted = ctx.extracted
    raw_text = ctx.raw_text
    out: list[ClinicalAlert] = []
    for temp_f, ev in extract_temp_f(extracted, raw_text):
        if temp_f >= 103.0:
            out.append(
                ClinicalAlert(
                    severity="HIGH",
                    category="RED_FLAG_VITAL",
                    **alert_text(language, "high_fever", temp=ev),
                    matched_evidence=[ev],
                )
            )
    return out


# Each rule is a pure function of the context, so new rules are one function + one list entry.


RED_FLAG_RULES: tuple[Rule, ...] = (
    _flag_acute_coronary,
    _flag_stroke,
    _flag_anaphylaxis,
    _flag_hypoxia,
    _flag_blood_pressure,
    _flag_high_fever,
)
