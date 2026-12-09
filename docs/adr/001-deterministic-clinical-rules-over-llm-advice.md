# ADR 001: Deterministic Clinical Rules Over LLM Medical Advice

- **Status:** Accepted
- **Date:** 2026-12-09

## Context
MedBridge ingests messy prescriptions, lab reports, voice clips, and multilingual emergency notes. Large language models excel at multimodal extraction and translation, but probabilistic text generation cannot be trusted as the sole mechanism for life-critical drug interaction checks, allergy cross-reactivity, or vital-sign triage thresholds — especially with Indian brand names (`Ecosprin`, `Acitrom`, `Augmentin`, `Sorbitrate`, `Suhagra`, `Septran`, `Glycomet`, `Dolo`).

## Decision
Separate **probabilistic extraction** (Gemini Flash) from **deterministic clinical safety screening** (`app/safety_engine.py`, `app/rules/`, `app/drug_catalog.py`, `app/vitals.py`):
- Gemini extracts structured facts (`ExtractedMedicalData`) grounded with verbatim `source_quote` evidence.
- Pure-Python deterministic rules normalize Indian and global brands to generics and evaluate drug-drug interactions, allergy cross-reactivity, duplicate therapy, renal contraindications, and multilingual red-flag symptoms/vitals.
- Every rule is a pure function with unit tests in `tests/`.

## Consequences
- **Positive:** Zero hallucination risk in critical alerts (`Warfarin + Aspirin`, `Nitrates + Sildenafil`, `Penicillin -> Augmentin`, `Sulfa -> Septran`, `BP >= 180/120`, `SpO2 < 92%`); 100% reproducible and testable offline without an API key; safe re-evaluation after human edits on `POST /api/confirm`.
- **Trade-off:** Rule coverage is bounded to the curated catalog and rule table; mitigated by pairing Layer 4 with Layer 3 (independent Gemini Auditor) and Layer 5 (mandatory human review).
