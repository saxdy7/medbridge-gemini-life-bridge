"""Layer 4: the deterministic clinical safety engine (pure Python, no LLM).

- Drug-drug interaction and duplicate-therapy rules
- Allergy cross-reactivity checks
- Renal contraindications (e.g. metformin with raised creatinine)
- Multilingual (English, Hindi/Hinglish, Telugu) red-flag symptom and vital-sign detection

Supporting pieces live in their own modules: the brand-to-generic catalogue (app.drug_catalog),
Layer 2 quote grounding (app.grounding) and vital-sign parsers (app.vitals). They are re-exported
here so existing imports keep working.
"""

from __future__ import annotations

import re
from collections.abc import Callable
from dataclasses import dataclass, field

from app.drug_catalog import (
    ACEI_ARB,
    ANTICOAGULANTS,
    DIURETICS,
    NITRATES,
    NSAIDS,
    OMEPRAZOLE_CLASS,
    PDE5_INHIBITORS,
    PENICILLINS,
    SSRIS,
    SULFONAMIDES,
    normalize_medication_name,
)
from app.grounding import quote_appears_in_source, verify_quote_grounding
from app.locales import ALERT_TEXT
from app.schemas import (
    ClinicalAlert,
    ExtractedMedicalData,
    NormalizedMedicationInfo,
    SafetyEngineResult,
    SupportedLanguage,
    TriageLevel,
)
from app.vitals import extract_bp_values, extract_creatinine_value, extract_spo2_values, extract_temp_f


def _alert_text(lang: SupportedLanguage, key: str, **params: object) -> dict[str, str]:
    """Localised title / message / action for an alert, falling back to English for any missing language."""
    entry = ALERT_TEXT[key]
    title, message, action = entry.get(lang) or entry["en"]
    return {
        "title": title.format(**params),
        "message": message.format(**params),
        "action": action.format(**params),
    }


@dataclass
class _RuleContext:
    """Everything a clinical rule needs, computed once per analysis."""

    language: SupportedLanguage
    extracted: ExtractedMedicalData
    raw_text: str
    all_generics: set[str]
    generic_to_originals: dict[str, list[str]]
    combined_l: str
    normalized_meds: list[NormalizedMedicationInfo] = field(default_factory=list)

    @property
    def active_anticoags(self) -> set[str]:
        return self.all_generics & ANTICOAGULANTS

    @property
    def active_nsaids(self) -> set[str]:
        return self.all_generics & NSAIDS

    @property
    def has_aspirin(self) -> bool:
        return "aspirin" in self.all_generics

    def ev(self, generics_subset: set[str]) -> list[str]:
        """Human-readable evidence labels ("Brand (generic)") for a set of generics."""
        items: list[str] = []
        for g in sorted(generics_subset):
            for orig in self.generic_to_originals.get(g, []):
                label = f"{orig} ({g})" if g not in orig.lower() else orig
                if label not in items:
                    items.append(label)
        return items


def _build_context(extracted: ExtractedMedicalData, raw_text: str, language: SupportedLanguage) -> _RuleContext:
    """Normalise every medication once and assemble the shared rule context."""
    normalized_meds: list[NormalizedMedicationInfo] = []
    generic_to_originals: dict[str, list[str]] = {}
    all_generics: set[str] = set()
    for med in extracted.medications:
        gens, dclass = normalize_medication_name(med.name, med.generic_name)
        primary_generic = " + ".join(gens)
        if not med.generic_name:
            med.generic_name = primary_generic
        normalized_meds.append(
            NormalizedMedicationInfo(original_name=med.name, generic_name=primary_generic, drug_class=dclass)
        )
        for g in gens:
            all_generics.add(g)
            generic_to_originals.setdefault(g, []).append(med.name)

    combined = " ".join(
        [
            raw_text or "",
            extracted.chief_complaint or "",
            " ".join(s.description for s in extracted.symptoms),
            " ".join(f"{v.name} {v.value} {v.unit}" for v in extracted.vitals_and_labs),
        ]
    )
    return _RuleContext(
        language=language,
        extracted=extracted,
        raw_text=raw_text,
        all_generics=all_generics,
        generic_to_originals=generic_to_originals,
        combined_l=combined.lower(),
        normalized_meds=normalized_meds,
    )


def _rule_bleeding_risk(ctx: _RuleContext) -> list[ClinicalAlert]:
    """Rule DDI-1: Warfarin/Acitrom + Aspirin or NSAIDs -> CRITICAL bleeding."""
    language = ctx.language
    _ev = ctx.ev
    active_anticoags = ctx.active_anticoags
    active_nsaids = ctx.active_nsaids
    has_aspirin = ctx.has_aspirin
    out: list[ClinicalAlert] = []
    if active_anticoags and (has_aspirin or active_nsaids):
        offending = active_anticoags | ({"aspirin"} if has_aspirin else set()) | active_nsaids
        out.append(
            ClinicalAlert(
                severity="CRITICAL",
                category="DRUG_INTERACTION",
                **_alert_text(language, "bleeding_risk"),
                matched_evidence=_ev(offending),
            )
        )
    return out


def _rule_nitrate_pde5(ctx: _RuleContext) -> list[ClinicalAlert]:
    """Rule DDI-2: Nitrates + PDE5 inhibitors (Sildenafil/Tadalafil) -> CRITICAL fatal hypotension."""
    language = ctx.language
    all_generics = ctx.all_generics
    _ev = ctx.ev
    out: list[ClinicalAlert] = []
    active_nitrates = all_generics & NITRATES
    active_pde5 = all_generics & PDE5_INHIBITORS
    if active_nitrates and active_pde5:
        out.append(
            ClinicalAlert(
                severity="CRITICAL",
                category="DRUG_INTERACTION",
                **_alert_text(language, "nitrate_pde5"),
                matched_evidence=_ev(active_nitrates | active_pde5),
            )
        )
    return out


def _rule_clopidogrel_ppi(ctx: _RuleContext) -> list[ClinicalAlert]:
    """Rule DDI-3: Clopidogrel + Omeprazole/Esomeprazole -> HIGH reduced efficacy."""
    language = ctx.language
    all_generics = ctx.all_generics
    _ev = ctx.ev
    out: list[ClinicalAlert] = []
    active_omep = all_generics & OMEPRAZOLE_CLASS
    if "clopidogrel" in all_generics and active_omep:
        out.append(
            ClinicalAlert(
                severity="HIGH",
                category="DRUG_INTERACTION",
                **_alert_text(language, "clopidogrel_ppi"),
                matched_evidence=_ev({"clopidogrel"} | active_omep),
            )
        )
    return out


def _rule_duplicate_paracetamol(ctx: _RuleContext) -> list[ClinicalAlert]:
    """Rule DDI-4: Duplicate Paracetamol (e.g. Dolo 650 + Crocin) -> HIGH overdose/hepatotoxicity."""
    language = ctx.language
    generic_to_originals = ctx.generic_to_originals
    out: list[ClinicalAlert] = []
    paracetamol_sources = generic_to_originals.get("paracetamol", [])
    if len(paracetamol_sources) >= 2:
        out.append(
            ClinicalAlert(
                severity="HIGH",
                category="DUPLICATE_THERAPY",
                **_alert_text(language, "duplicate_paracetamol", sources=", ".join(paracetamol_sources)),
                matched_evidence=paracetamol_sources,
            )
        )
    return out


def _rule_duplicate_nsaid(ctx: _RuleContext) -> list[ClinicalAlert]:
    """Rule DDI-5: Duplicate NSAIDs (2+ NSAIDs or Aspirin + NSAID without anticoag) -> HIGH GI/renal."""
    language = ctx.language
    generic_to_originals = ctx.generic_to_originals
    active_anticoags = ctx.active_anticoags
    active_nsaids = ctx.active_nsaids
    has_aspirin = ctx.has_aspirin
    out: list[ClinicalAlert] = []
    nsaid_entries = []
    for g in active_nsaids:
        nsaid_entries.extend(generic_to_originals.get(g, []))
    if len(nsaid_entries) >= 2 or (has_aspirin and len(nsaid_entries) >= 1 and not active_anticoags):
        ev_list = list(dict.fromkeys(nsaid_entries + (generic_to_originals.get("aspirin", []) if has_aspirin else [])))
        out.append(
            ClinicalAlert(
                severity="HIGH",
                category="DUPLICATE_THERAPY",
                **_alert_text(language, "duplicate_nsaid"),
                matched_evidence=ev_list,
            )
        )
    return out


def _rule_triple_whammy(ctx: _RuleContext) -> list[ClinicalAlert]:
    """Rule DDI-6: Triple Whammy (ACEi/ARB + NSAID + Diuretic) -> HIGH AKI."""
    language = ctx.language
    all_generics = ctx.all_generics
    _ev = ctx.ev
    active_nsaids = ctx.active_nsaids
    out: list[ClinicalAlert] = []
    active_ace_arb = all_generics & ACEI_ARB
    active_diuretics = all_generics & DIURETICS
    if active_ace_arb and active_nsaids and active_diuretics:
        out.append(
            ClinicalAlert(
                severity="HIGH",
                category="DRUG_INTERACTION",
                **_alert_text(language, "triple_whammy"),
                matched_evidence=_ev(active_ace_arb | active_nsaids | active_diuretics),
            )
        )
    return out


def _rule_ssri_tramadol(ctx: _RuleContext) -> list[ClinicalAlert]:
    """Rule DDI-7: SSRI + Tramadol -> HIGH Serotonin Syndrome."""
    language = ctx.language
    all_generics = ctx.all_generics
    _ev = ctx.ev
    out: list[ClinicalAlert] = []
    active_ssris = all_generics & SSRIS
    if active_ssris and "tramadol" in all_generics:
        out.append(
            ClinicalAlert(
                severity="HIGH",
                category="DRUG_INTERACTION",
                **_alert_text(language, "ssri_tramadol"),
                matched_evidence=_ev(active_ssris | {"tramadol"}),
            )
        )
    return out


def _rule_metformin_renal(ctx: _RuleContext) -> list[ClinicalAlert]:
    """Rule DDI-8: Metformin + Elevated Creatinine (>= 1.5 mg/dL) -> HIGH Lactic Acidosis."""
    language = ctx.language
    all_generics = ctx.all_generics
    _ev = ctx.ev
    extracted = ctx.extracted
    raw_text = ctx.raw_text
    out: list[ClinicalAlert] = []
    creatinine_val = extract_creatinine_value(extracted, raw_text)
    if "metformin" in all_generics and creatinine_val is not None and creatinine_val >= 1.5:
        out.append(
            ClinicalAlert(
                severity="HIGH",
                category="RENAL_CONTRAINDICATION",
                **_alert_text(language, "metformin_renal", creatinine=creatinine_val),
                matched_evidence=[*_ev({"metformin"}), f"Serum Creatinine: {creatinine_val} mg/dL"],
            )
        )
    return out


def _rule_allergy_conflicts(ctx: _RuleContext) -> list[ClinicalAlert]:
    """--- 2. ALLERGY CROSS-REACTIVITY ---."""
    language = ctx.language
    all_generics = ctx.all_generics
    _ev = ctx.ev
    extracted = ctx.extracted
    out: list[ClinicalAlert] = []
    for allergy in extracted.allergies:
        sub_l = allergy.substance.lower()
        matched_drugs: set[str] = set()
        cross_reason = ""

        # Penicillin cross-reactivity
        if any(k in sub_l for k in ("penicillin", "amoxicillin", "ampicillin", "beta-lactam", "augmentin")):
            overlap = all_generics & PENICILLINS
            if overlap:
                matched_drugs |= overlap
                cross_reason = "Penicillin / beta-lactam cross-reactivity"

        # Sulfa cross-reactivity
        if any(k in sub_l for k in ("sulfa", "sulfonamide", "sulfamethoxazole", "bactrim", "septran")):
            overlap = all_generics & SULFONAMIDES
            if overlap:
                matched_drugs |= overlap
                cross_reason = "Sulfonamide cross-reactivity"

        # Aspirin / NSAID cross-reactivity
        if any(k in sub_l for k in ("aspirin", "nsaid", "ibuprofen", "diclofenac", "naproxen")):
            overlap = all_generics & (NSAIDS | {"aspirin"})
            if overlap:
                matched_drugs |= overlap
                cross_reason = "Aspirin / NSAID cross-reactivity"

        # Direct substance match
        for med in extracted.medications:
            if sub_l and (sub_l in med.name.lower() or sub_l in med.generic_name.lower()):
                gens, _ = normalize_medication_name(med.name, med.generic_name)
                matched_drugs.update(gens)
                if not cross_reason:
                    cross_reason = "Direct allergen match"

        if matched_drugs:
            drug_labels = _ev(matched_drugs)
            out.append(
                ClinicalAlert(
                    severity="CRITICAL",
                    category="ALLERGY_CONFLICT",
                    **_alert_text(
                        language,
                        "allergy_conflict",
                        substance=allergy.substance,
                        drugs=", ".join(drug_labels),
                        reaction=allergy.reaction or "reported reaction",
                        reason=cross_reason,
                    ),
                    matched_evidence=[f"Allergy: {allergy.substance}", *drug_labels],
                )
            )
    return out


def _flag_acute_coronary(ctx: _RuleContext) -> list[ClinicalAlert]:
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
                **_alert_text(
                    language, "acute_coronary", radiation=" with arm/jaw radiation or sweating" if has_rad_sweat else ""
                ),
                matched_evidence=ev,
            )
        )
    return out


def _flag_stroke(ctx: _RuleContext) -> list[ClinicalAlert]:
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
                **_alert_text(language, "stroke"),
                matched_evidence=["FAST neurological red flag detected"],
            )
        )
    return out


def _flag_anaphylaxis(ctx: _RuleContext) -> list[ClinicalAlert]:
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
                **_alert_text(language, "anaphylaxis"),
                matched_evidence=["Airway/throat swelling symptom detected"],
            )
        )
    return out


def _flag_hypoxia(ctx: _RuleContext) -> list[ClinicalAlert]:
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
                **_alert_text(language, "hypoxia"),
                matched_evidence=ev,
            )
        )
    return out


def _flag_blood_pressure(ctx: _RuleContext) -> list[ClinicalAlert]:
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
                    **_alert_text(language, "hypertensive_crisis", sbp=sbp, dbp=dbp),
                    matched_evidence=[ev],
                )
            )
        elif sbp < 90 or dbp < 60:
            out.append(
                ClinicalAlert(
                    severity="CRITICAL",
                    category="RED_FLAG_VITAL",
                    **_alert_text(language, "hypotension", sbp=sbp, dbp=dbp),
                    matched_evidence=[ev],
                )
            )
    return out


def _flag_high_fever(ctx: _RuleContext) -> list[ClinicalAlert]:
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
                    **_alert_text(language, "high_fever", temp=ev),
                    matched_evidence=[ev],
                )
            )
    return out


# Each rule is a pure function of the context, so new rules are one function + one list entry.
DRUG_INTERACTION_RULES: tuple[Callable[[_RuleContext], list[ClinicalAlert]], ...] = (
    _rule_bleeding_risk,
    _rule_nitrate_pde5,
    _rule_clopidogrel_ppi,
    _rule_duplicate_paracetamol,
    _rule_duplicate_nsaid,
    _rule_triple_whammy,
    _rule_ssri_tramadol,
    _rule_metformin_renal,
)
RED_FLAG_RULES: tuple[Callable[[_RuleContext], list[ClinicalAlert]], ...] = (
    _flag_acute_coronary,
    _flag_stroke,
    _flag_anaphylaxis,
    _flag_hypoxia,
    _flag_blood_pressure,
    _flag_high_fever,
)


def _apply(rules: tuple[Callable[[_RuleContext], list[ClinicalAlert]], ...], ctx: _RuleContext) -> list[ClinicalAlert]:
    return [alert for rule in rules for alert in rule(ctx)]


def run_safety_engine(
    extracted: ExtractedMedicalData,
    raw_text: str = "",
    language: SupportedLanguage = "en",
) -> SafetyEngineResult:
    """Layer 4: Deterministic clinical rule engine for drug interactions, allergy conflicts, and red flags."""
    ctx = _build_context(extracted, raw_text, language)
    drug_interactions = _apply(DRUG_INTERACTION_RULES, ctx)
    allergy_conflicts = _rule_allergy_conflicts(ctx)
    red_flags = _apply(RED_FLAG_RULES, ctx)
    normalized_meds = ctx.normalized_meds

    # Aggregate severity counts & triage level
    all_alerts = drug_interactions + allergy_conflicts + red_flags
    critical_count = sum(1 for a in all_alerts if a.severity == "CRITICAL")
    high_count = sum(1 for a in all_alerts if a.severity == "HIGH")

    if critical_count > 0:
        triage_level: TriageLevel = "RED_IMMEDIATE"
    elif high_count > 0:
        triage_level = "ORANGE_URGENT"
    elif len(all_alerts) > 0:
        triage_level = "YELLOW_DELAYED"
    else:
        triage_level = "GREEN_STANDARD"

    return SafetyEngineResult(
        triage_level=triage_level,
        drug_interactions=drug_interactions,
        allergy_conflicts=allergy_conflicts,
        red_flags=red_flags,
        normalized_medications=normalized_meds,
        total_alerts=len(all_alerts),
        critical_count=critical_count,
        high_count=high_count,
    )


__all__ = [
    "normalize_medication_name",
    "quote_appears_in_source",
    "run_safety_engine",
    "verify_quote_grounding",
]
