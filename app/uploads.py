"""In-memory upload validation: MIME allowlist, size limit and file count (nothing touches disk)."""

from __future__ import annotations

from fastapi import HTTPException, UploadFile

from app.config import ALLOWED_MIME_TYPES, MAX_FILE_BYTES, MAX_FILES

Attachment = tuple[bytes, str, str]
"""Raw bytes, normalised MIME type and original filename of one validated upload."""


def normalize_mime(content_type: str | None) -> str:
    """Strip parameters (``; charset=...``) and lower-case a Content-Type header."""
    if not content_type:
        return ""
    return content_type.split(";")[0].strip().lower()


async def read_and_validate_upload(upload: UploadFile, label: str) -> Attachment | None:
    """Read one upload into memory, enforcing the MIME allowlist and the 5 MB limit."""
    if not upload.filename:
        return None
    mime = normalize_mime(upload.content_type)
    if mime not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{upload.content_type}' for {label}. Allowed: JPEG, PNG, WEBP, PDF, WEBM, WAV, MP3, OGG, MP4.",
        )
    data = await upload.read(MAX_FILE_BYTES + 1)
    if not data:
        return None
    if len(data) > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail=f"File '{upload.filename}' exceeds the 5 MB limit.")
    return data, mime, upload.filename


async def collect_attachments(files: list[UploadFile] | None, audio: UploadFile | None) -> list[Attachment]:
    """Validate and read every uploaded file plus the optional voice note."""
    uploads = [f for f in (files or []) if f.filename]
    if len(uploads) > MAX_FILES:
        raise HTTPException(status_code=400, detail=f"Maximum {MAX_FILES} files allowed per analysis.")
    labelled = [(u, f"file #{i}") for i, u in enumerate(uploads, start=1)]
    if audio is not None and audio.filename:
        labelled.append((audio, "audio recording"))
    attachments: list[Attachment] = []
    for upload, label in labelled:
        parsed = await read_and_validate_upload(upload, label)
        if parsed:
            attachments.append(parsed)
    return attachments
