# ADR 002: Two-Pass Gemini Extractor and Independent Auditor

- **Status:** Accepted
- **Date:** 2026-12-09

## Context
Single-pass LLM extraction from noisy handwritten prescriptions, blurry pill strips, or panicked speech can silently invent dosages, misread handwriting, or omit allergies. Programmatic string matching (Layer 2) catches fabricated quotes in text inputs, but cannot directly string-match quotes derived from images, PDFs, or audio recordings.

## Decision
Run a **two-pass Gemini Flash pipeline** (`app/gemini_pipeline.py`):
1. **Pass 1 (Extractor):** Receives the raw multimodal input wrapped in `<UNTRUSTED_INPUT>` delimiters and emits strict Pydantic-validated JSON (`ExtractedMedicalData`) where every medication, allergy, condition, vital/lab, and symptom requires a `source_quote`.
2. **Pass 2 (Independent Auditor):** A separate Gemini Flash call receives the original input alongside the Pass 1 JSON to flag hallucinations, dosage ambiguities, unsupported claims, and missing critical information, returning an `AuditorResult` (`trust_score`, `discrepancies`, `missing_critical_info`).
3. **Resilience:** Bounded timeouts, model fallback chain, and graceful Pass-2 degradation ensure transient upstream `503` errors never discard a valid Pass-1 extraction and Layer-4 safety screen.

## Consequences
- **Positive:** Catches multimodal extraction errors before they reach clinicians and surfaces explicit discrepancies to the human reviewer.
- **Trade-off:** Adds one extra Gemini Flash call per analysis (~1–3 s); mitigated by using Flash-tier models, a shared HTTP client, and non-blocking `asyncio.to_thread` execution.
