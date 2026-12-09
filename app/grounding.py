"""Layer 2: source-quote grounding. Every extracted fact must cite text that really is in the input."""

from __future__ import annotations

import re

from app.schemas import ExtractedMedicalData, QuoteGroundingResult

_PLACEHOLDER_QUOTES = {"n/a", "none", "unknown", "null", "-"}
_QUOTE_TOKEN_OVERLAP_THRESHOLD = 0.8


def _normalize_for_matching(text: str) -> str:
    """Lowercase, drop punctuation and collapse whitespace (Unicode-aware, so Hindi/Telugu work)."""
    cleaned = re.sub(r"[^\w\s]", " ", (text or "").lower())
    return " ".join(cleaned.split())


def quote_appears_in_source(quote: str, source_text: str) -> bool:
    """Return whether the quote occurs in the source, allowing minor punctuation/spacing differences.

    Exact normalized substring match first; otherwise at least 80% of the quote's words
    must appear in the source (tolerates small transcription differences by Gemini).
    """
    q = _normalize_for_matching(quote)
    src = _normalize_for_matching(source_text)
    if not q or not src:
        return False
    if q in src:
        return True
    quote_tokens = q.split()
    source_tokens = set(src.split())
    matched = sum(1 for tok in quote_tokens if tok in source_tokens)
    return matched / len(quote_tokens) >= _QUOTE_TOKEN_OVERLAP_THRESHOLD


def verify_quote_grounding(
    extracted: ExtractedMedicalData,
    source_text: str = "",
    has_attachments: bool = False,
) -> QuoteGroundingResult:
    """Layer 2: Programmatic check that every extracted clinical fact is backed by a real source quote.

    A fact is grounded when its source_quote is non-empty AND, for text-only input, the quote
    actually appears in the submitted text. When images/PDFs/audio were attached, a quote may
    come from those files (which cannot be string-matched here), so only the non-empty rule
    applies and the independent Gemini auditor (Layer 3) cross-checks them.
    """
    total_facts = 0
    grounded_count = 0
    ungrounded: list[str] = []
    check_against_text = bool(source_text.strip()) and not has_attachments

    def _check(label: str, quote: str | None) -> None:
        nonlocal total_facts, grounded_count
        total_facts += 1
        q = (quote or "").strip()
        if len(q) < 2 or q.lower() in _PLACEHOLDER_QUOTES:
            ungrounded.append(label)
        elif check_against_text and not quote_appears_in_source(q, source_text):
            ungrounded.append(f"{label} (quote not found in input)")
        else:
            grounded_count += 1

    if extracted.chief_complaint.strip():
        _check(f"Chief complaint: {extracted.chief_complaint}", extracted.chief_complaint_quote)

    for m in extracted.medications:
        _check(f"Medication: {m.name}", m.source_quote)
    for a in extracted.allergies:
        _check(f"Allergy: {a.substance}", a.source_quote)
    for c in extracted.conditions:
        _check(f"Condition: {c.name}", c.source_quote)
    for v in extracted.vitals_and_labs:
        _check(f"Vital/Lab: {v.name} {v.value}", v.source_quote)
    for s in extracted.symptoms:
        _check(f"Symptom: {s.description}", s.source_quote)

    return QuoteGroundingResult(
        passed=(len(ungrounded) == 0 and total_facts > 0),
        grounded_count=grounded_count,
        total_facts=total_facts,
        ungrounded_items=ungrounded,
    )
