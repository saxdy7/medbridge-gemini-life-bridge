"""Opt-in, expiring handoff links: save, open and delete a human-verified case."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Header, HTTPException

from app.case_store import CaseStore, build_case_store, is_valid_case_id, ttl_seconds_from_env
from app.config import logger
from app.handoff import build_confirm_response, utc_iso
from app.schemas import ConfirmRequest, ConfirmResponse, SavedCaseResponse, StoredCaseResponse

router = APIRouter(prefix="/api/cases", tags=["cases"])

# Firestore on Cloud Run (CASE_STORE=firestore), bounded in-memory store everywhere else.
case_store: CaseStore = build_case_store()
CASE_TTL_SECONDS = ttl_seconds_from_env()

_NOT_FOUND = "Case not found or expired."


@router.post("", response_model=SavedCaseResponse, status_code=201)
async def save_verified_case(payload: ConfirmRequest) -> SavedCaseResponse:
    """Save the server-rebuilt verified handoff under an unguessable, expiring link.

    The stored content is rebuilt here from the signed, human-confirmed request, so a client
    cannot store arbitrary text, and nothing is saved unless the user explicitly asks.
    """
    result = build_confirm_response(payload)
    try:
        receipt = await case_store.save(result.model_dump(mode="json"), CASE_TTL_SECONDS)
    except Exception as exc:
        logger.error("Case store save failed: %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Saving is temporarily unavailable.") from exc
    return SavedCaseResponse(
        case_id=receipt.case_id,
        delete_token=receipt.delete_token,
        saved_at_utc=utc_iso(receipt.saved_at),
        expires_at_utc=utc_iso(receipt.expires_at),
        storage_backend=case_store.backend,
    )


@router.get("/{case_id}", response_model=StoredCaseResponse)
async def get_verified_case(case_id: str) -> StoredCaseResponse:
    """Open a saved, unexpired handoff by its link id."""
    case = await case_store.get(case_id) if is_valid_case_id(case_id) else None
    if case is None:
        raise HTTPException(status_code=404, detail=_NOT_FOUND)
    return StoredCaseResponse(
        case_id=case.case_id,
        saved_at_utc=utc_iso(case.saved_at),
        expires_at_utc=utc_iso(case.expires_at),
        storage_backend=case_store.backend,
        result=ConfirmResponse.model_validate(case.result),
    )


@router.delete("/{case_id}", status_code=204)
async def delete_verified_case(
    case_id: str,
    x_delete_token: Annotated[str, Header(min_length=1, max_length=128)],
) -> None:
    """Delete a saved handoff; requires the one-time delete token returned at save time."""
    if not is_valid_case_id(case_id) or not await case_store.delete(case_id, x_delete_token):
        raise HTTPException(status_code=404, detail="Case not found, expired, or wrong delete token.")
