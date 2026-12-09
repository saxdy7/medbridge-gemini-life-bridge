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
from datetime import datetime, timezone
from pathlib import Path
from typing import Deque, Dict, List, Optional, Tuple

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.demo_cases import get_demo_case, get_fallback_auditor_result, list_demo_cases_public
from app.gemini_pipeline import (
    detect_input_language,
    get_gemini_model,
    is_gemini_configured,
    run_gemini_extraction_and_audit,
)
from app.qr_card import build_qr_health_card
from app.safety_engine import run_safety_engine, verify_quote_grounding
from app.schemas import (
    AnalyzeResponse,
    ChecklistItem,
    ClinicalAlert,
    ConfirmRequest,
    ConfirmResponse,
    ERHandoffSummary,
    ExtractedMedicalData,
    SafetyEngineResult,
    SupportedLanguage,
    VerificationReport,
)

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"), format="%(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("medbridge")

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_OUT_DIR = BASE_DIR / "frontend" / "out"
FRONTEND_NEXT_DIR = FRONTEND_OUT_DIR / "_next"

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
RATE_LIMITED_PATHS = {"/api/analyze", "/api/confirm"}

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
        self._hits: Dict[str, Deque[float]] = {}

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

DISCLAIMERS = {
    "en": (
        "CLINICAL DECISION SUPPORT ONLY — MedBridge is NOT a medical diagnosis or treatment tool. "
        "Verify every extracted fact against source quotes before acting. In an emergency, call 108 / 112 immediately."
    ),
    "hi": (
        "केवल क्लिनिकल सहायता के लिए — MedBridge कोई चिकित्सा निदान नहीं है। "
        "कार्रवाई से पहले हर जानकारी को मूल उद्धरण से सत्यापित करें। आपातकाल में तुरंत 108 / 112 पर कॉल करें।"
    ),
    "te": (
        "క్లినికల్ సహాయం కోసం మాత్రమే — MedBridge వైద్య నిర్ధారణ కాదు. "
        "చర్య తీసుకునే ముందు ప్రతి అంశాన్ని మూల కోట్‌లతో ధృవీకరించండి. అత్యవసర పరిస్థితిలో వెంటనే 108 / 112 కు కాల్ చేయండి."
    ),
}

STATELESS_NOTICES = {
    "en": "Zero-Storage Privacy Verified: All patient data was processed strictly in RAM and never written to disk or any database.",
    "hi": "जीरो-स्टोरेज गोपनीयता सत्यापित: मरीज का पूरा डेटा केवल RAM में प्रोसेस किया गया और कहीं भी सेव नहीं किया गया।",
    "te": "జీరో-స్టోరేజ్ గోప్యత ధృవీకరించబడింది: రోగి డేటా పూర్తిగా RAM లో మాత్రమే ప్రాసెస్ చేయబడింది, ఎక్కడా సేవ్ చేయబడలేదు.",
}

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
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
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


def _normalize_language(lang: Optional[str]) -> SupportedLanguage:
    if lang in ("en", "hi", "te"):
        return lang
    return "en"


def _normalize_mime(content_type: Optional[str]) -> str:
    if not content_type:
        return ""
    return content_type.split(";")[0].strip().lower()


def _sign_confirmation_token(analysis_id: str) -> str:
    return hmac.new(_SESSION_SECRET, analysis_id.encode("utf-8"), hashlib.sha256).hexdigest()


def _verify_confirmation_token(analysis_id: str, token: str) -> bool:
    expected = _sign_confirmation_token(analysis_id)
    return hmac.compare_digest(expected, (token or "").strip())


async def _read_and_validate_upload(upload: UploadFile, label: str) -> Optional[Tuple[bytes, str, str]]:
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
    """Build structured SBAR ER Handoff Summary localized for en / hi / te."""
    meds_str = ", ".join(
        f"{m.name}" + (f" ({m.generic_name})" if m.generic_name and m.generic_name.lower() not in m.name.lower() else "")
        + (f" {m.dose}" if m.dose else "")
        + (f" {m.frequency}" if m.frequency else "")
        for m in extracted.medications
    ) or "None reported"
    allergies_str = ", ".join(
        f"{a.substance} ({a.reaction})" if a.reaction else a.substance
        for a in extracted.allergies
    ) or "No known drug allergies reported"
    conditions_str = ", ".join(c.name for c in extracted.conditions) or "None reported"
    vitals_str = ", ".join(
        f"{v.name}: {v.value}{(' ' + v.unit) if v.unit else ''}" for v in extracted.vitals_and_labs
    ) or "No vitals/labs recorded"
    symptoms_str = ", ".join(s.description for s in extracted.symptoms) or extracted.chief_complaint or "Not specified"

    all_alerts = safety.allergy_conflicts + safety.drug_interactions + safety.red_flags
    alert_titles = "; ".join(f"[{a.severity}] {a.title}" for a in all_alerts) or "No critical automated alerts triggered"
    top_actions = "; ".join(dict.fromkeys(a.action for a in all_alerts[:3]))

    if language == "hi":
        situation = (
            f"मरीज: {extracted.patient_name} ({extracted.age_sex}, ब्लड ग्रुप: {extracted.blood_group}) | "
            f"ट्राइएज: {safety.triage_level} | मुख्य समस्या: {extracted.chief_complaint or symptoms_str}।"
        )
        background = (
            f"पूर्व बीमारियाँ: {conditions_str}। "
            f"एलर्जी: {allergies_str}। "
            f"दवाइयाँ: {meds_str}। "
            f"वाइटल्स/लैब: {vitals_str}।"
        )
        assessment = (
            f"सत्यापित क्लिनिकल अलर्ट ({safety.total_alerts} कुल, {safety.critical_count} गंभीर): {alert_titles}।"
        )
        recommendation = (
            top_actions
            if top_actions
            else "आपातकालीन चिकित्सक द्वारा पूर्ण जांच और दवाइयों की समीक्षा कराएं। आपातकाल में 108/112 पर कॉल करें।"
        )
    elif language == "te":
        situation = (
            f"రోగి: {extracted.patient_name} ({extracted.age_sex}, బ్లడ్ గ్రూప్: {extracted.blood_group}) | "
            f"ట్రయేజ్: {safety.triage_level} | ప్రధాన సమస్య: {extracted.chief_complaint or symptoms_str}."
        )
        background = (
            f"వ్యాధుల చరిత్ర: {conditions_str}. "
            f"అలెర్జీలు: {allergies_str}. "
            f"మందులు: {meds_str}. "
            f"వైటల్స్/ల్యాబ్స్: {vitals_str}."
        )
        assessment = (
            f"ధృవీకరించబడిన క్లినికల్ హెచ్చరికలు ({safety.total_alerts} మొత్తం, {safety.critical_count} తీవ్రమైనవి): {alert_titles}."
        )
        recommendation = (
            top_actions
            if top_actions
            else "అత్యవసర వైద్యుడిచే పూర్తి పరీక్ష మరియు మందుల సమీక్ష చేయించండి. అత్యవసరమైతే 108/112 కు కాల్ చేయండి."
        )
    else:
        situation = (
            f"Patient: {extracted.patient_name} ({extracted.age_sex}, Blood Group: {extracted.blood_group}) | "
            f"Triage: {safety.triage_level} | Chief Complaint: {extracted.chief_complaint or symptoms_str}."
        )
        background = (
            f"Conditions: {conditions_str}. "
            f"Allergies: {allergies_str}. "
            f"Active Medications: {meds_str}. "
            f"Vitals/Labs: {vitals_str}."
        )
        assessment = (
            f"Verified Clinical Alerts ({safety.total_alerts} total, {safety.critical_count} CRITICAL, "
            f"{safety.high_count} HIGH): {alert_titles}."
        )
        recommendation = (
            top_actions
            if top_actions
            else "Proceed with standard clinical evaluation and medication reconciliation."
        )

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
) -> List[ChecklistItem]:
    items: List[ChecklistItem] = []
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
        generic_tag = f" ({med.generic_name})" if med.generic_name and med.generic_name.lower() not in med.name.lower() else ""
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
        "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>MedBridge API</title></head>"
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
        "languages": ["en", "hi", "te"],
    }


@app.get("/api/demo-cases")
async def get_demo_cases():
    return {"cases": list_demo_cases_public()}


@app.post("/api/analyze", response_model=AnalyzeResponse)
async def analyze_clinical_input(
    text: Optional[str] = Form(default=""),
    language: Optional[str] = Form(default="en"),
    demo_case_id: Optional[str] = Form(default=None),
    files: Optional[List[UploadFile]] = File(default=None),
    audio: Optional[UploadFile] = File(default=None),
):
    lang = _normalize_language(language)
    raw_text = (text or "").strip()

    demo_case = get_demo_case(demo_case_id) if demo_case_id else None
    if demo_case_id and not demo_case:
        raise HTTPException(status_code=400, detail=f"Unknown demo_case_id: '{demo_case_id}'.")

    if demo_case and not raw_text:
        raw_text = demo_case["input_text"]

    # Validate & read files strictly into memory
    attachments: List[Tuple[bytes, str, str]] = []
    if files:
        non_empty_uploads = [f for f in files if f and f.filename]
        if len(non_empty_uploads) > MAX_FILES:
            raise HTTPException(
                status_code=400,
                detail=f"Maximum {MAX_FILES} files allowed per analysis.",
            )
        for idx, upload in enumerate(non_empty_uploads, start=1):
            parsed = await _read_and_validate_upload(upload, f"file #{idx}")
            if parsed:
                attachments.append(parsed)

    if audio and audio.filename:
        parsed_audio = await _read_and_validate_upload(audio, "audio recording")
        if parsed_audio:
            attachments.append(parsed_audio)

    if not raw_text and not attachments:
        raise HTTPException(
            status_code=400,
            detail="Please provide patient notes, upload a prescription/lab file, record a voice note, or select a demo case.",
        )

    detected_lang = demo_case["language"] if demo_case and not (text or "").strip() else detect_input_language(raw_text)

    # Execute Gemini Live Pass 1 + Pass 2 if configured, else graceful demo fallback
    if is_gemini_configured():
        try:
            # Blocking SDK calls run in a worker thread so the event loop keeps serving other requests
            extracted, auditor = await asyncio.to_thread(
                run_gemini_extraction_and_audit,
                text=raw_text,
                attachments=attachments,
                language=lang,
            )
            mode = "gemini_live"
        except Exception as exc:
            # Log the error type only: messages could echo patient content
            logger.error("Gemini pipeline failed: %s", type(exc).__name__)
            if demo_case:
                extracted = demo_case["fallback_extracted"].model_copy(deep=True)
                auditor = get_fallback_auditor_result(demo_case["id"], lang)
                auditor.discrepancies.append(f"Live Gemini fallback triggered: {type(exc).__name__}")
                mode = "demo_fallback"
            else:
                raise HTTPException(
                    status_code=502,
                    detail="AI analysis is temporarily unavailable. Please try again, or use a demo case.",
                ) from exc
    elif demo_case:
        extracted = demo_case["fallback_extracted"].model_copy(deep=True)
        auditor = get_fallback_auditor_result(demo_case["id"], lang)
        mode = "demo_fallback"
    else:
        raise HTTPException(
            status_code=503,
            detail=(
                "GEMINI_API_KEY is not configured on the server. "
                "Configure GEMINI_API_KEY to analyze custom text, images, PDFs, or audio — "
                "or select one of the 3 built-in demo cases."
            ),
        )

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


@app.post("/api/confirm", response_model=ConfirmResponse)
async def confirm_and_unlock_actions(payload: ConfirmRequest):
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

    confirmed_at_utc = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    # Sort combined alerts by severity
    severity_rank = {"CRITICAL": 0, "HIGH": 1, "MODERATE": 2, "LOW": 3, "INFO": 4}
    combined_alerts: List[ClinicalAlert] = sorted(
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
