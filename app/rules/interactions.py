"""Drug-drug interactions, duplicate therapy, renal contraindications and allergy cross-reactivity."""

from __future__ import annotations

from app.drug_catalog import (
    ACEI_ARB,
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
from app.rules.context import Rule, RuleContext, alert_text
from app.schemas import (
    ClinicalAlert,
)
from app.vitals import extract_creatinine_value


def _rule_bleeding_risk(ctx: RuleContext) -> list[ClinicalAlert]:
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
                **alert_text(language, "bleeding_risk"),
                matched_evidence=_ev(offending),
            )
        )
    return out


def _rule_nitrate_pde5(ctx: RuleContext) -> list[ClinicalAlert]:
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
                **alert_text(language, "nitrate_pde5"),
                matched_evidence=_ev(active_nitrates | active_pde5),
            )
        )
    return out


def _rule_clopidogrel_ppi(ctx: RuleContext) -> list[ClinicalAlert]:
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
                **alert_text(language, "clopidogrel_ppi"),
                matched_evidence=_ev({"clopidogrel"} | active_omep),
            )
        )
    return out


def _rule_duplicate_paracetamol(ctx: RuleContext) -> list[ClinicalAlert]:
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
                **alert_text(language, "duplicate_paracetamol", sources=", ".join(paracetamol_sources)),
                matched_evidence=paracetamol_sources,
            )
        )
    return out


def _rule_duplicate_nsaid(ctx: RuleContext) -> list[ClinicalAlert]:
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
                **alert_text(language, "duplicate_nsaid"),
                matched_evidence=ev_list,
            )
        )
    return out


def _rule_triple_whammy(ctx: RuleContext) -> list[ClinicalAlert]:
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
                **alert_text(language, "triple_whammy"),
                matched_evidence=_ev(active_ace_arb | active_nsaids | active_diuretics),
            )
        )
    return out


def _rule_ssri_tramadol(ctx: RuleContext) -> list[ClinicalAlert]:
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
                **alert_text(language, "ssri_tramadol"),
                matched_evidence=_ev(active_ssris | {"tramadol"}),
            )
        )
    return out


def _rule_metformin_renal(ctx: RuleContext) -> list[ClinicalAlert]:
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
                **alert_text(language, "metformin_renal", creatinine=creatinine_val),
                matched_evidence=[*_ev({"metformin"}), f"Serum Creatinine: {creatinine_val} mg/dL"],
            )
        )
    return out


def check_allergy_conflicts(ctx: RuleContext) -> list[ClinicalAlert]:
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
                    **alert_text(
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


DRUG_INTERACTION_RULES: tuple[Rule, ...] = (
    _rule_bleeding_risk,
    _rule_nitrate_pde5,
    _rule_clopidogrel_ppi,
    _rule_duplicate_paracetamol,
    _rule_duplicate_nsaid,
    _rule_triple_whammy,
    _rule_ssri_tramadol,
    _rule_metformin_renal,
)
