"""FastAPI application: the 5-layer verified analyze/confirm flow and the static Next.js UI."""

from __future__ import annotations

import asyncio
import uuid
from typing import Annotated, Any

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles

from app.config import (
    CORS_DEV_ORIGINS,
    FRONTEND_NEXT_DIR,
    FRONTEND_OUT_DIR,
    MAX_FILE_BYTES,
    MAX_FILES,
    RATE_LIMIT_PER_MINUTE,
    logger,
)
from app.demo_cases import DemoCase, get_demo_case, get_fallback_auditor_result, list_demo_cases_public
from app.gemini_pipeline import (
    detect_input_language,
    get_gemini_model,
    is_gemini_configured,
    run_gemini_extraction_and_audit,
)
from app.handoff import build_confirm_response, normalize_language
from app.locales import DISCLAIMERS, LANGUAGES
from app.routes import cases
from app.safety_engine import run_safety_engine, verify_quote_grounding
from app.schemas import (
    AnalysisMode,
    AnalyzeResponse,
    AuditorResult,
    ConfirmRequest,
    ConfirmResponse,
    ExtractedMedicalData,
    SupportedLanguage,
    VerificationReport,
)
from app.security import rate_limiter, security_headers_middleware, sign_confirmation_token
from app.uploads import Attachment, collect_attachments

__all__ = ["MAX_FILES", "MAX_FILE_BYTES", "RATE_LIMIT_PER_MINUTE", "app", "rate_limiter"]

app = FastAPI(
    title="MedBridge — 5-Layer Verified Clinical Bridge",
    description="Multimodal emergency triage & medication safety verification powered by Gemini.",
    version="1.0.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(CORS_DEV_ORIGINS),
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-Delete-Token"],
)
app.middleware("http")(security_headers_middleware)
app.include_router(cases.router)

if FRONTEND_NEXT_DIR.exists():
    app.mount("/_next", StaticFiles(directory=str(FRONTEND_NEXT_DIR)), name="next_static")

_FRONTEND_MISSING_HTML = (
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>MedBridge API</title></head>'
    "<body><main><h1>MedBridge API is running</h1>"
    "<p>Frontend not built yet. Run <code>npm run build</code> in <code>frontend/</code>.</p>"
    "</main></body></html>"
)


@app.get("/", response_model=None)
async def serve_index() -> FileResponse | HTMLResponse:
    """Serve the Next.js static export, or a short notice when it has not been built."""
    next_index = FRONTEND_OUT_DIR / "index.html"
    if next_index.exists():
        return FileResponse(str(next_index))
    return HTMLResponse(_FRONTEND_MISSING_HTML)


@app.get("/_next/{asset_path:path}")
async def serve_next_asset_fallback(asset_path: str) -> FileResponse:
    """Serve Next.js assets even if ``frontend/out`` was built after import; blocks path traversal."""
    base = FRONTEND_NEXT_DIR.resolve()
    target = (base / asset_path).resolve()
    if not FRONTEND_NEXT_DIR.exists() or not target.is_relative_to(base) or not target.is_file():
        raise HTTPException(status_code=404, detail="Not found")
    return FileResponse(str(target))


@app.get("/health")
async def health_check() -> dict[str, Any]:
    """Report liveness, the Gemini model in use and which storage backend is active."""
    return {
        "status": "ok",
        "service": "medbridge",
        "model": get_gemini_model(),
        "gemini_configured": is_gemini_configured(),
        "stateless": True,
        "storage": cases.case_store.backend,
        "storage_mode": "opt-in, expiring",
        "languages": list(LANGUAGES),
    }


@app.get("/api/demo-cases")
async def get_demo_cases() -> dict[str, list[dict[str, str]]]:
    """List the built-in multilingual demo scenarios."""
    return {"cases": list_demo_cases_public()}


def _demo_result(demo_case: DemoCase, lang: SupportedLanguage) -> tuple[ExtractedMedicalData, AuditorResult]:
    extracted = demo_case["fallback_extracted"].model_copy(deep=True)
    return extracted, get_fallback_auditor_result(demo_case["id"], lang)


async def _extract_and_audit(
    raw_text: str,
    attachments: list[Attachment],
    lang: SupportedLanguage,
    demo_case: DemoCase | None,
) -> tuple[ExtractedMedicalData, AuditorResult, AnalysisMode]:
    """Run Gemini Pass 1 + Pass 2, falling back to the offline result for built-in demo cases."""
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
        # Blocking SDK calls run in a worker thread so the event loop keeps serving other requests.
        extracted, auditor = await asyncio.to_thread(
            run_gemini_extraction_and_audit, text=raw_text, attachments=attachments, language=lang
        )
    except Exception as exc:
        # Log the error type only: messages could echo patient content.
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


def _resolve_demo_case(demo_case_id: str | None) -> DemoCase | None:
    if not demo_case_id:
        return None
    demo_case = get_demo_case(demo_case_id)
    if demo_case is None:
        raise HTTPException(status_code=400, detail=f"Unknown demo_case_id: '{demo_case_id}'.")
    return demo_case


@app.post("/api/analyze", response_model=AnalyzeResponse)
async def analyze_clinical_input(
    text: Annotated[str | None, Form()] = "",
    language: Annotated[str | None, Form()] = "en",
    demo_case_id: Annotated[str | None, Form()] = None,
    files: Annotated[list[UploadFile] | None, File()] = None,
    audio: Annotated[UploadFile | None, File()] = None,
) -> AnalyzeResponse:
    """Run Layers 1-4 on messy input and return locked results plus a Layer-5 confirmation token."""
    lang = normalize_language(language)
    typed_text = (text or "").strip()
    demo_case = _resolve_demo_case(demo_case_id)
    raw_text = typed_text or (demo_case["input_text"] if demo_case else "")

    attachments = await collect_attachments(files, audio)
    if not raw_text and not attachments:
        raise HTTPException(
            status_code=400,
            detail="Please provide patient notes, upload a prescription/lab file, record a voice note, or select a demo case.",
        )
    detected_lang = demo_case["language"] if demo_case and not typed_text else detect_input_language(raw_text)

    extracted, auditor, mode = await _extract_and_audit(raw_text, attachments, lang, demo_case)
    # Layer 1: strict Pydantic validation.
    extracted = ExtractedMedicalData.model_validate(extracted.model_dump())
    # Layer 2: programmatic source-quote grounding.
    grounding = verify_quote_grounding(extracted, source_text=raw_text, has_attachments=bool(attachments))
    # Layer 4: deterministic clinical safety engine.
    safety = run_safety_engine(extracted, raw_text=raw_text, language=lang)
    # Layer 5: outputs stay locked until a human confirms with this HMAC token.
    analysis_id = str(uuid.uuid4())

    return AnalyzeResponse(
        analysis_id=analysis_id,
        language=lang,
        detected_input_language=detected_lang,
        mode=mode,
        locked=True,
        confirmation_token=sign_confirmation_token(analysis_id),
        extracted=extracted,
        verification=VerificationReport(
            layer1_schema_valid=True,
            layer2_quote_grounding=grounding,
            layer3_gemini_auditor=auditor,
            layer4_safety_engine=safety,
            layer5_user_confirmed=False,
        ),
        disclaimer=DISCLAIMERS[lang],
    )


@app.post("/api/confirm", response_model=ConfirmResponse)
async def confirm_and_unlock_actions(payload: ConfirmRequest) -> ConfirmResponse:
    """Layer-5 gate: unlock the ER handoff suite only for a signed, human-confirmed analysis."""
    return build_confirm_response(payload)
