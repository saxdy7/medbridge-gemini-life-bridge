"""MedBridge FastAPI Application — Stateless 5-Layer Verified Clinical Bridge."""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import logging
import os
import secrets
import time
import uuid
from collections import deque
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.case_store import build_case_store, is_valid_case_id, ttl_seconds_from_env
from app.demo_cases import get_demo_case, get_fallback_auditor_result, list_demo_cases_public
from app.gemini_pipeline import (
    detect_input_language,
    get_gemini_model,
    is_gemini_configured,
    run_gemini_extraction_and_audit,
)
from app.locales import DISCLAIMERS, LANGUAGES, SBAR_TEMPLATES, STATELESS_NOTICES
from app.qr_card import build_qr_health_card
from app.safety_engine import run_safety_engine, verify_quote_grounding
from app.schemas import (
    AnalyzeResponse,
    AuditorResult,
    ChecklistItem,
    ClinicalAlert,
    ConfirmRequest,
    ConfirmResponse,
    ERHandoffSummary,
    ExtractedMedicalData,
    SafetyEngineResult,
    SavedCaseResponse,
    StoredCaseResponse,
    SupportedLanguage,
    VerificationReport,
)

# Local development: read GEMINI_API_KEY etc. from a git-ignored .env file.
# Real environment variables (Cloud Run / Render secrets) always take precedence.
load_dotenv(Path(__file__).resolve().parent.parent / ".env", override=False)

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"), format="%(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("medbridge")

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_OUT_DIR = BASE_DIR / "frontend" / "out"
FRONTEND_NEXT_DIR = FRONTEND_OUT_DIR / "_next"

# Opt-in, expiring storage for human-verified handoffs (Firestore on Cloud Run, memory locally).
case_store = build_case_store()
CASE_TTL_SECONDS = ttl_seconds_from_env()

MAX_FILES = 3
MAX_FILE_BYTES = 5 * 1024 * 1024  # 5 MB per file
ALLOWED_MIME_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "application/pdf",
    "audio/webm",
    "audio/wav",
    "audio/x-wav",
    "audio/mpeg",
    "audio/mp3",
    "audio/ogg",
    "audio/mp4",
    "video/webm",
    "video/mp4",
}

# Per-client rate limit on the Gemini-backed endpoint (protects API quota and cost from abuse)
RATE_LIMIT_PER_MINUTE = int(os.getenv("RATE_LIMIT_PER_MINUTE", "20"))
RATE_LIMIT_WINDOW_SECONDS = 60.0
RATE_LIMITED_PATHS = {"/api/analyze", "/api/confirm", "/api/cases"}

# Next.js static export needs inline bootstrap scripts/styles; everything else is same-origin only.
CONTENT_SECURITY_POLICY = (
    "default-src 'self'; "
    "script-src 'self' 'unsafe-inline'; "
    "style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data: blob:; "
    "media-src 'self' blob:; "
    "font-src 'self' data:; "
    "connect-src 'self'; "
    "object-src 'none'; "
    "base-uri 'self'; "
    "form-action 'self'; "
    "frame-ancestors 'none'"
)


class SlidingWindowRateLimiter:
    """In-memory sliding-window limiter keyed by client IP (single Cloud Run instance scope)."""

    def __init__(self, max_requests: int, window_seconds: float) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = {}

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        hits = self._hits.setdefault(key, deque())
        while hits and now - hits[0] > self.window_seconds:
            hits.popleft()
        if len(hits) >= self.max_requests:
            return False
        hits.append(now)
        return True

    def reset(self) -> None:
        self._hits.clear()


rate_limiter = SlidingWindowRateLimiter(RATE_LIMIT_PER_MINUTE, RATE_LIMIT_WINDOW_SECONDS)


def _client_ip(request: Request) -> str:
    """Client IP behind Cloud Run's front end (first X-Forwarded-For hop), else the socket peer."""
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


# Ephemeral in-memory HMAC secret (or SESSION_SECRET env var) — zero database, zero disk storage
_SESSION_SECRET: bytes = (os.getenv("SESSION_SECRET") or secrets.token_hex(32)).encode("utf-8")

app = FastAPI(
    title="MedBridge — 5-Layer Verified Clinical Bridge",
    description="Stateless multimodal healthcare triage & medication safety verification powered by Gemini Flash.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-Delete-Token"],
)

if FRONTEND_NEXT_DIR.exists():
    app.mount("/_next", StaticFiles(directory=str(FRONTEND_NEXT_DIR)), name="next_static")


@app.middleware("http")
async def add_security_and_privacy_headers(request: Request, call_next):
    if request.method == "POST" and request.url.path in RATE_LIMITED_PATHS:
        if not rate_limiter.allow(_client_ip(request)):
            response = JSONResponse(
                status_code=429,
                content={"detail": "Too many requests. Please wait a minute and try again."},
                headers={"Retry-After": str(int(RATE_LIMIT_WINDOW_SECONDS))},
            )
        else:
            response = await call_next(request)
    else:
        response = await call_next(request)
    response.headers["Content-Security-Policy"] = CONTENT_SECURITY_POLICY
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "camera=(), geolocation=(), microphone=(self)"
    if request.url.path.startswith("/api/") or request.url.path == "/health":
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        response.headers["Pragma"] = "no-cache"
    return response


def _normalize_language(lang: str | None) -> SupportedLanguage:
    return lang if lang in LANGUAGES else "en"  # type: ignore[return-value]


def _normalize_mime(content_type: str | None) -> str:
    if not content_type:
        return ""
    return content_type.split(";")[0].strip().lower()


def _sign_confirmation_token(analysis_id: str) -> str:
    return hmac.new(_SESSION_SECRET, analysis_id.encode("utf-8"), hashlib.sha256).hexdigest()


def _verify_confirmation_token(analysis_id: str, token: str) -> bool:
    expected = _sign_confirmation_token(analysis_id)
    return hmac.compare_digest(expected, (token or "").strip())


async def _read_and_validate_upload(upload: UploadFile, label: str) -> tuple[bytes, str, str] | None:
    """Read an uploaded file strictly into memory while validating MIME type and <= 5MB limit."""
    if not upload or not upload.filename:
        return None
    mime = _normalize_mime(upload.content_type)
    if mime not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{upload.content_type}' for {label}. Allowed: JPEG, PNG, WEBP, PDF, WEBM, WAV, MP3, OGG, MP4.",
        )
    data = await upload.read(MAX_FILE_BYTES + 1)
    if len(data) == 0:
        return None
    if len(data) > MAX_FILE_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"File '{upload.filename}' exceeds the 5 MB limit.",
        )
    return (data, mime, upload.filename)


def _build_er_handoff_summary(
    extracted: ExtractedMedicalData,
    safety: SafetyEngineResult,
    language: SupportedLanguage,
) -> ERHandoffSummary:
    """Build the structured SBAR ER handoff summary in the requested language."""
    meds_str = (
        ", ".join(
            f"{m.name}"
            + (f" ({m.generic_name})" if m.generic_name and m.generic_name.lower() not in m.name.lower() else "")
            + (f" {m.dose}" if m.dose else "")
            + (f" {m.frequency}" if m.frequency else "")
            for m in extracted.medications
        )
        or "None reported"
    )
    allergies_str = (
        ", ".join(f"{a.substance} ({a.reaction})" if a.reaction else a.substance for a in extracted.allergies)
        or "No known drug allergies reported"
    )
    conditions_str = ", ".join(c.name for c in extracted.conditions) or "None reported"
    vitals_str = (
        ", ".join(f"{v.name}: {v.value}{(' ' + v.unit) if v.unit else ''}" for v in extracted.vitals_and_labs)
        or "No vitals/labs recorded"
    )
    symptoms_str = ", ".join(s.description for s in extracted.symptoms) or extracted.chief_complaint or "Not specified"

    all_alerts = safety.allergy_conflicts + safety.drug_interactions + safety.red_flags
    alert_titles = (
        "; ".join(f"[{a.severity}] {a.title}" for a in all_alerts) or "No critical automated alerts triggered"
    )
    top_actions = "; ".join(dict.fromkeys(a.action for a in all_alerts[:3]))

    situation_t, background_t, assessment_t, default_reco = SBAR_TEMPLATES.get(language, SBAR_TEMPLATES["en"])
    situation = situation_t.format(
        name=extracted.patient_name,
        age_sex=extracted.age_sex,
        blood=extracted.blood_group,
        triage=safety.triage_level,
        complaint=extracted.chief_complaint or symptoms_str,
    )
    background = background_t.format(
        conditions=conditions_str, allergies=allergies_str, meds=meds_str, vitals=vitals_str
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


def _build_checklist(
    extracted: ExtractedMedicalData,
    safety: SafetyEngineResult,
) -> list[ChecklistItem]:
    items: list[ChecklistItem] = []
    idx = 1

    # Critical alerts first
    for alert in safety.allergy_conflicts + safety.drug_interactions + safety.red_flags:
        items.append(
            ChecklistItem(
                id=f"chk-{idx}",
                category="ALERT",
                priority=alert.severity,
                item=alert.title,
                detail=alert.action,
                source_quote=", ".join(alert.matched_evidence),
                checked=False,
            )
        )
        idx += 1

    # Allergies
    for allergy in extracted.allergies:
        items.append(
            ChecklistItem(
                id=f"chk-{idx}",
                category="ALLERGY",
                priority="CRITICAL" if allergy.severity.upper() == "CRITICAL" else "HIGH",
                item=f"Allergy: {allergy.substance}",
                detail=allergy.reaction or "Confirm reaction severity and avoid cross-reactive drugs.",
                source_quote=allergy.source_quote,
                checked=False,
            )
        )
        idx += 1

    # Medications
    for med in extracted.medications:
        generic_tag = (
            f" ({med.generic_name})" if med.generic_name and med.generic_name.lower() not in med.name.lower() else ""
        )
        dose_freq = " · ".join(p for p in [med.dose, med.frequency] if p) or "Verify dose & timing"
        items.append(
            ChecklistItem(
                id=f"chk-{idx}",
                category="MEDICATION",
                priority="MODERATE",
                item=f"{med.name}{generic_tag}",
                detail=dose_freq,
                source_quote=med.source_quote,
                checked=False,
            )
        )
        idx += 1

    # Abnormal vitals / labs
    for v in extracted.vitals_and_labs:
        flag_upper = (v.flag or "NORMAL").upper()
        priority = "CRITICAL" if flag_upper == "CRITICAL" else ("HIGH" if flag_upper in ("HIGH", "LOW") else "INFO")
        items.append(
            ChecklistItem(
                id=f"chk-{idx}",
                category="VITAL_LAB",
                priority=priority,
                item=f"{v.name}: {v.value} {v.unit}".strip(),
                detail=f"Flag: {flag_upper}",
                source_quote=v.source_quote,
                checked=False,
            )
        )
        idx += 1

    return items


@app.get("/")
async def serve_index():
    next_index = FRONTEND_OUT_DIR / "index.html"
    if next_index.exists():
        return FileResponse(str(next_index))
    return HTMLResponse(
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>MedBridge API</title></head>'
        "<body><main><h1>MedBridge API is running</h1>"
        "<p>Frontend not built yet. Run <code>npm run build</code> in <code>frontend/</code>.</p>"
        "</main></body></html>"
    )


@app.get("/_next/{asset_path:path}")
async def serve_next_asset_fallback(asset_path: str):
    """Serve Next.js static export assets even if frontend/out was built after app import."""
    if not FRONTEND_NEXT_DIR.exists():
        raise HTTPException(status_code=404, detail="Not found")
    base = FRONTEND_NEXT_DIR.resolve()
    target = (base / asset_path).resolve()
    if not target.is_relative_to(base) or not target.is_file():
        raise HTTPException(status_code=404, detail="Not found")
    return FileResponse(str(target))


@app.get("/health")
async def health_check():
    return {
        "status": "ok",
        "service": "medbridge",
        "model": get_gemini_model(),
        "gemini_configured": is_gemini_configured(),
        "stateless": True,
        "storage": case_store.backend,
        "storage_mode": "opt-in, expiring",
        "languages": list(LANGUAGES),
    }


@app.get("/api/demo-cases")
async def get_demo_cases():
    return {"cases": list_demo_cases_public()}


async def _collect_attachments(
    files: list[UploadFile] | None, audio: UploadFile | None
) -> list[tuple[bytes, str, str]]:
    """Validate & read uploads strictly into memory (never to disk)."""
    attachments: list[tuple[bytes, str, str]] = []
    uploads = [f for f in (files or []) if f and f.filename]
    if len(uploads) > MAX_FILES:
        raise HTTPException(status_code=400, detail=f"Maximum {MAX_FILES} files allowed per analysis.")
    labelled = [(u, f"file #{i}") for i, u in enumerate(uploads, start=1)]
    if audio and audio.filename:
        labelled.append((audio, "audio recording"))
    for upload, label in labelled:
        parsed = await _read_and_validate_upload(upload, label)
        if parsed:
            attachments.append(parsed)
    return attachments


def _demo_result(demo_case: dict, lang: SupportedLanguage) -> tuple[ExtractedMedicalData, AuditorResult]:
    extracted = demo_case["fallback_extracted"].model_copy(deep=True)
    return extracted, get_fallback_auditor_result(demo_case["id"], lang)


async def _extract_and_audit(
    raw_text: str,
    attachments: list[tuple[bytes, str, str]],
    lang: SupportedLanguage,
    demo_case: dict | None,
) -> tuple[ExtractedMedicalData, AuditorResult, str]:
    """Run Gemini Pass 1 + Pass 2, falling back to the offline demo result for built-in demo cases."""
    if not is_gemini_configured():
        if demo_case:
            return (*_demo_result(demo_case, lang), "demo_fallback")
        raise HTTPException(
            status_code=503,
            detail=(
                "GEMINI_API_KEY is not configured on the server. "
                "Configure GEMINI_API_KEY to analyze custom text, images, PDFs, or audio — "
                "or select one of the 3 built-in demo cases."
            ),
        )
    try:
        # Blocking SDK calls run in a worker thread so the event loop keeps serving other requests
        extracted, auditor = await asyncio.to_thread(
            run_gemini_extraction_and_audit, text=raw_text, attachments=attachments, language=lang
        )
    except Exception as exc:
        # Log the error type only: messages could echo patient content
        logger.error("Gemini pipeline failed: %s", type(exc).__name__)
        if not demo_case:
            raise HTTPException(
                status_code=502,
                detail="AI analysis is temporarily unavailable. Please try again, or use a demo case.",
            ) from exc
        extracted, auditor = _demo_result(demo_case, lang)
        auditor.discrepancies.append(f"Live Gemini fallback triggered: {type(exc).__name__}")
        return extracted, auditor, "demo_fallback"
    return extracted, auditor, "gemini_live"


@app.post("/api/analyze", response_model=AnalyzeResponse)
async def analyze_clinical_input(
    text: Annotated[str | None, Form()] = "",
    language: Annotated[str | None, Form()] = "en",
    demo_case_id: Annotated[str | None, Form()] = None,
    files: Annotated[list[UploadFile] | None, File()] = None,
    audio: Annotated[UploadFile | None, File()] = None,
):
    lang = _normalize_language(language)
    raw_text = (text or "").strip()

    demo_case = get_demo_case(demo_case_id) if demo_case_id else None
    if demo_case_id and not demo_case:
        raise HTTPException(status_code=400, detail=f"Unknown demo_case_id: '{demo_case_id}'.")

    if demo_case and not raw_text:
        raw_text = demo_case["input_text"]

    attachments = await _collect_attachments(files, audio)

    if not raw_text and not attachments:
        raise HTTPException(
            status_code=400,
            detail="Please provide patient notes, upload a prescription/lab file, record a voice note, or select a demo case.",
        )

    detected_lang = demo_case["language"] if demo_case and not (text or "").strip() else detect_input_language(raw_text)

    extracted, auditor, mode = await _extract_and_audit(raw_text, attachments, lang, demo_case)

    # Layer 1: Strict Pydantic validation (guaranteed by ExtractedMedicalData)
    extracted = ExtractedMedicalData.model_validate(extracted.model_dump())

    # Layer 2: Programmatic source-quote grounding check
    layer2 = verify_quote_grounding(extracted, source_text=raw_text, has_attachments=bool(attachments))

    # Layer 4: Deterministic pure-Python clinical safety engine
    layer4 = run_safety_engine(extracted, raw_text=raw_text, language=lang)

    # Layer 5: Lock outputs and issue HMAC-SHA256 confirmation token
    analysis_id = str(uuid.uuid4())
    confirmation_token = _sign_confirmation_token(analysis_id)

    verification = VerificationReport(
        layer1_schema_valid=True,
        layer2_quote_grounding=layer2,
        layer3_gemini_auditor=auditor,
        layer4_safety_engine=layer4,
        layer5_user_confirmed=False,
    )

    return AnalyzeResponse(
        analysis_id=analysis_id,
        language=lang,
        detected_input_language=detected_lang,
        mode=mode,
        locked=True,
        confirmation_token=confirmation_token,
        extracted=extracted,
        verification=verification,
        disclaimer=DISCLAIMERS[lang],
    )


def _build_confirm_response(payload: ConfirmRequest) -> ConfirmResponse:
    """Layer-5 gate + server-side rebuild of every verified output from the confirmed facts."""
    # Layer 5 Enforcement: Mandatory Human-in-the-Loop Confirmation Gate
    if not payload.user_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Human confirmation (user_confirmed=true) is required before unlocking clinical outputs.",
        )

    if not _verify_confirmation_token(payload.analysis_id, payload.confirmation_token):
        raise HTTPException(
            status_code=403,
            detail="Invalid or tampered confirmation_token for this analysis_id.",
        )

    lang = _normalize_language(payload.language)

    # Re-run deterministic Layer 4 clinical safety engine on user-confirmed/edited extracted facts
    safety_recheck = run_safety_engine(payload.extracted, raw_text="", language=lang)

    confirmed_at_utc = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")

    # Sort combined alerts by severity
    severity_rank = {"CRITICAL": 0, "HIGH": 1, "MODERATE": 2, "LOW": 3, "INFO": 4}
    combined_alerts: list[ClinicalAlert] = sorted(
        safety_recheck.allergy_conflicts + safety_recheck.drug_interactions + safety_recheck.red_flags,
        key=lambda a: severity_rank.get(a.severity, 9),
    )

    er_handoff = _build_er_handoff_summary(payload.extracted, safety_recheck, lang)
    checklist = _build_checklist(payload.extracted, safety_recheck)
    qr_card = build_qr_health_card(payload.extracted, safety_recheck, confirmed_at_utc)

    return ConfirmResponse(
        confirmed=True,
        confirmed_at_utc=confirmed_at_utc,
        language=lang,
        er_handoff_summary=er_handoff,
        medication_allergy_checklist=checklist,
        red_flag_alerts=combined_alerts,
        qr_health_card=qr_card,
        safety_recheck=safety_recheck,
        stateless_notice=STATELESS_NOTICES[lang],
    )


@app.post("/api/confirm", response_model=ConfirmResponse)
async def confirm_and_unlock_actions(payload: ConfirmRequest):
    return _build_confirm_response(payload)


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


@app.post("/api/cases", response_model=SavedCaseResponse, status_code=201)
async def save_verified_case(payload: ConfirmRequest):
    """Opt-in: save the server-rebuilt verified handoff under an unguessable, expiring link.

    The stored content is rebuilt here from the signed, human-confirmed request, so a client
    cannot store arbitrary text, and nothing is saved unless the user explicitly asks.
    """
    result = _build_confirm_response(payload)
    try:
        receipt = await case_store.save(result.model_dump(mode="json"), CASE_TTL_SECONDS)
    except Exception as exc:
        logger.error("Case store save failed: %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Saving is temporarily unavailable.") from exc
    return SavedCaseResponse(
        case_id=receipt.case_id,
        delete_token=receipt.delete_token,
        saved_at_utc=_iso(receipt.saved_at),
        expires_at_utc=_iso(receipt.expires_at),
        storage_backend=case_store.backend,
    )


@app.get("/api/cases/{case_id}", response_model=StoredCaseResponse)
async def get_verified_case(case_id: str):
    if not is_valid_case_id(case_id):
        raise HTTPException(status_code=404, detail="Case not found or expired.")
    case = await case_store.get(case_id)
    if case is None:
        raise HTTPException(status_code=404, detail="Case not found or expired.")
    return StoredCaseResponse(
        case_id=case.case_id,
        saved_at_utc=_iso(case.saved_at),
        expires_at_utc=_iso(case.expires_at),
        storage_backend=case_store.backend,
        result=ConfirmResponse.model_validate(case.result),
    )


@app.delete("/api/cases/{case_id}", status_code=204)
async def delete_verified_case(
    case_id: str,
    x_delete_token: Annotated[str, Header(min_length=1, max_length=128)],
):
    if not is_valid_case_id(case_id) or not await case_store.delete(case_id, x_delete_token):
        raise HTTPException(status_code=404, detail="Case not found, expired, or wrong delete token.")
