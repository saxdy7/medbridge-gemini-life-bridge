"""Shared, precomputed facts every clinical rule reads (normalised drugs, symptom text, language)."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field

from app.drug_catalog import (
    ANTICOAGULANTS,
    NSAIDS,
    normalize_medication_name,
)
from app.locales import ALERT_TEXT
from app.schemas import (
    ClinicalAlert,
    ExtractedMedicalData,
    NormalizedMedicationInfo,
    SupportedLanguage,
)


def alert_text(lang: SupportedLanguage, key: str, **params: object) -> dict[str, str]:
    """Localised title / message / action for an alert, falling back to English for any missing language."""
    entry = ALERT_TEXT[key]
    title, message, action = entry.get(lang) or entry["en"]
    return {
        "title": title.format(**params),
        "message": message.format(**params),
        "action": action.format(**params),
    }


@dataclass
class RuleContext:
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
        """Anticoagulants the patient takes."""
        return self.all_generics & ANTICOAGULANTS

    @property
    def active_nsaids(self) -> set[str]:
        """NSAIDs the patient takes."""
        return self.all_generics & NSAIDS

    @property
    def has_aspirin(self) -> bool:
        """Whether aspirin (incl. Ecosprin and combinations) is among the drugs."""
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


def build_context(extracted: ExtractedMedicalData, raw_text: str, language: SupportedLanguage) -> RuleContext:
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
    return RuleContext(
        language=language,
        extracted=extracted,
        raw_text=raw_text,
        all_generics=all_generics,
        generic_to_originals=generic_to_originals,
        combined_l=combined.lower(),
        normalized_meds=normalized_meds,
    )


Rule = Callable[[RuleContext], list[ClinicalAlert]]
"""A clinical rule: a pure function from the shared context to zero or more alerts."""


def apply_rules(rules: tuple[Rule, ...], ctx: RuleContext) -> list[ClinicalAlert]:
    """Run every rule in order and concatenate their alerts."""
    return [alert for rule in rules for alert in rule(ctx)]
