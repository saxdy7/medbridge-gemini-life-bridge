"""Gemini 2.5 Flash Multimodal 2-Pass Pipeline (Pass 1 Extractor + Pass 2 Independent Auditor).

All multimodal bytes (images, PDFs, audio) are passed directly from memory to the Gemini API
via `google.genai.types.Part.from_bytes` — zero disk writes, zero persistent storage.
"""

from __future__ import annotations

import os
import re
import time
from functools import lru_cache
from typing import List, Tuple

import httpx
from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.schemas import AuditorResult, ExtractedMedicalData, SupportedLanguage

DEFAULT_GEMINI_MODEL = "gemini-flash-latest"
FALLBACK_GEMINI_MODELS = ("gemini-flash-latest", "gemini-2.5-flash", "gemini-2.0-flash")
GEMINI_TIMEOUT_MS = 30000
TRANSIENT_STATUS_CODES = {429, 500, 502, 503, 504}

LANGUAGE_NAMES = {
    "en": "English",
    "hi": "Hindi (हिन्दी)",
    "te": "Telugu (తెలుగు)",
}


@lru_cache(maxsize=1)
def get_gemini_client(api_key: str) -> genai.Client:
    """Return one shared Gemini client per API key with a strict 30s per-request timeout."""
    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(timeout=GEMINI_TIMEOUT_MS),
    )


def _is_transient_error(exc: Exception) -> bool:
    """Identify transient upstream errors (503/500/429/timeouts) eligible for retry & fallback."""
    if isinstance(exc, (TimeoutError, ConnectionError, httpx.TimeoutException)):
        return True
    if isinstance(exc, genai_errors.ServerError):
        return True
    if isinstance(exc, genai_errors.APIError) and getattr(exc, "code", None) in TRANSIENT_STATUS_CODES:
        return True
    msg = str(exc).lower()
    return any(tok in msg for tok in ("503", "429", "unavailable", "resource_exhausted", "timed out", "timeout"))


def _is_model_not_found_error(exc: Exception) -> bool:
    """Identify 404 / NOT_FOUND model errors eligible for immediate fallback to the next candidate model."""
    if isinstance(exc, genai_errors.APIError) and getattr(exc, "code", None) == 404:
        return True
    msg = str(exc).lower()
    return "404" in msg and ("not_found" in msg or "not found" in msg)


def _get_candidate_models(primary_model: str) -> List[str]:
    """Return deduplicated candidate models starting from primary_model."""
    candidates: List[str] = []
    for m in (primary_model, *FALLBACK_GEMINI_MODELS):
        if m and m not in candidates:
            candidates.append(m)
    return candidates


def _generate_with_resilience(
    client: genai.Client,
    primary_model: str,
    contents: List[object],
    config: types.GenerateContentConfig,
):
    """Call Gemini with 1 transient retry (1.5s backoff) on primary and automatic fallback across candidate models (including 404)."""
    candidates = _get_candidate_models(primary_model)
    last_exc: Exception | None = None

    for idx, candidate in enumerate(candidates):
        try:
            return client.models.generate_content(
                model=candidate,
                contents=contents,
                config=config,
            )
        except Exception as exc:
            last_exc = exc
            if _is_model_not_found_error(exc):
                continue
            if not _is_transient_error(exc):
                raise
            # Retry the primary model once after a short backoff before falling back
            if idx == 0:
                time.sleep(1.5)
                try:
                    return client.models.generate_content(
                        model=candidate,
                        contents=contents,
                        config=config,
                    )
                except Exception as retry_exc:
                    last_exc = retry_exc
                    if _is_model_not_found_error(retry_exc) or _is_transient_error(retry_exc):
                        continue
                    raise

    assert last_exc is not None
    raise last_exc


def get_gemini_model() -> str:
    return (os.getenv("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL


def is_gemini_configured() -> bool:
    return bool((os.getenv("GEMINI_API_KEY") or "").strip())


def detect_input_language(text: str) -> str:
    """Lightweight script & keyword language detector for en / hi / te."""
    if not text:
        return "en"
    if re.search(r"[\u0900-\u097F]", text):
        return "hi"
    if re.search(r"[\u0C00-\u0C7F]", text):
        return "te"
    lower = text.lower()
    if any(w in lower for w in ("seene mein", "paseena", "bukhar", "dawai", "saans")):
        return "hi"
    if any(w in lower for w in ("chaati noppi", "jwaram", "mandulu", "oopiri")):
        return "te"
    return "en"


def _build_multimodal_parts(
    text: str,
    attachments: List[Tuple[bytes, str, str]],
) -> List[object]:
    """Assemble in-memory Gemini content parts without touching disk."""
    parts: List[object] = []
    if text.strip():
        parts.append(f"RAW PATIENT / CAREGIVER INPUT TEXT:\n{text.strip()}")
    for idx, (raw_bytes, mime_type, filename) in enumerate(attachments, start=1):
        parts.append(f"ATTACHMENT {idx} ({filename}, {mime_type}):")
        parts.append(types.Part.from_bytes(data=raw_bytes, mime_type=mime_type))
    return parts


def run_gemini_extraction_and_audit(
    text: str,
    attachments: List[Tuple[bytes, str, str]],
    language: SupportedLanguage = "en",
) -> Tuple[ExtractedMedicalData, AuditorResult]:
    """Execute Pass 1 (Structured Clinical Extractor) and Pass 2 (Independent Clinical Auditor)."""
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured.")

    model = get_gemini_model()
    target_lang_name = LANGUAGE_NAMES.get(language, "English")
    client = get_gemini_client(api_key)

    input_parts = _build_multimodal_parts(text, attachments)

    # --- PASS 1: Strict Clinical Extraction ---
    pass1_system = (
        "You are MedBridge Pass-1 Clinical Information Extractor. "
        "Your job is to extract structured clinical facts from messy multilingual text, prescription images, "
        "lab report PDFs, or panicked voice notes into the exact JSON schema.\n"
        "STRICT RULES:\n"
        "1. NEVER hallucinate or invent medications, doses, allergies, vitals, or diagnoses not present in the input.\n"
        "2. For EVERY medication, allergy, condition, vital/lab, and symptom, you MUST provide a non-empty verbatim "
        "`source_quote` copied directly from the input text, OCR text, or audio speech.\n"
        "3. Keep medication brand names as written in `name`, and populate `generic_name` with the standard lowercase "
        "generic drug name (e.g., Ecosprin -> aspirin, Dolo/Crocin -> paracetamol, Augmentin -> amoxicillin, "
        "Sorbitrate -> nitroglycerin, Suhagra -> sildenafil, Glycomet -> metformin, Septran -> sulfamethoxazole, "
        "Warf -> warfarin, Brufen -> ibuprofen).\n"
        f"4. Write descriptive fields (`chief_complaint`, symptom `description`) clearly for a clinician, "
        f"using {target_lang_name} where appropriate while preserving standard medical terms and exact source quotes."
    )

    pass1_contents = [
        "Extract all clinical facts from the following raw patient/caregiver input strictly following the JSON schema.",
        *input_parts,
    ]

    pass1_resp = _generate_with_resilience(
        client=client,
        primary_model=model,
        contents=pass1_contents,
        config=types.GenerateContentConfig(
            system_instruction=pass1_system,
            temperature=0.1,
            response_mime_type="application/json",
            response_schema=ExtractedMedicalData,
        ),
    )

    if getattr(pass1_resp, "parsed", None) is not None and isinstance(pass1_resp.parsed, ExtractedMedicalData):
        extracted = pass1_resp.parsed
    else:
        extracted = ExtractedMedicalData.model_validate_json(pass1_resp.text)

    # --- PASS 2: Independent Gemini Flash Auditor (Layer 3) ---
    pass2_system = (
        "You are MedBridge Layer-3 Independent Clinical Auditor. "
        "You are verifying Pass-1 AI clinical extraction against the original raw multimodal input.\n"
        "Check strictly for:\n"
        "1. Hallucinated or unsupported facts not backed by the raw input.\n"
        "2. Dosage, frequency, or brand-name ambiguities (e.g., illegible handwriting, unclear dose timing).\n"
        "3. Missed critical medications, allergies, vital signs, lab abnormalities, or emergency symptoms.\n"
        "4. Important clinical information missing from the raw input that ER staff should ask the patient/family.\n"
        f"Return your `summary`, `discrepancies`, and `missing_critical_info` in {target_lang_name}. "
        "Assign an honest `trust_score` from 0 to 100."
    )

    pass2_contents = [
        "Audit the Pass-1 JSON extraction below against the original raw input.",
        *input_parts,
        f"PASS-1 EXTRACTED JSON TO AUDIT:\n{extracted.model_dump_json(indent=2)}",
    ]

    try:
        pass2_resp = _generate_with_resilience(
            client=client,
            primary_model=model,
            contents=pass2_contents,
            config=types.GenerateContentConfig(
                system_instruction=pass2_system,
                temperature=0.0,
                response_mime_type="application/json",
                response_schema=AuditorResult,
            ),
        )
        if getattr(pass2_resp, "parsed", None) is not None and isinstance(pass2_resp.parsed, AuditorResult):
            auditor = pass2_resp.parsed
        else:
            auditor = AuditorResult.model_validate_json(pass2_resp.text)
    except Exception as exc:
        if not (_is_transient_error(exc) or _is_model_not_found_error(exc)):
            raise
        auditor = AuditorResult(
            passed=False,
            trust_score=70,
            summary=(
                "Independent Gemini auditor temporarily unavailable (upstream 503); "
                "Layer 1 schema, Layer 2 source-quote grounding, and Layer 4 deterministic clinical rules completed. "
                "Please carefully verify every quote before confirming."
            ),
            discrepancies=[],
            missing_critical_info=[
                "Second-pass AI audit skipped due to transient API load — manual verification required"
            ],
        )

    return extracted, auditor
