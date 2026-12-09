"""Runtime configuration: environment loading, paths, upload limits and HTTP security policy."""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path
from typing import Final

from dotenv import load_dotenv

BASE_DIR: Final = Path(__file__).resolve().parent.parent

# Local development reads GEMINI_API_KEY etc. from a git-ignored .env file.
# Real environment variables (Cloud Run / Render secrets) always take precedence.
load_dotenv(BASE_DIR / ".env", override=False)


class CloudLoggingFormatter(logging.Formatter):
    """One JSON object per line in the Google Cloud Logging structured format (``severity`` + ``message``).

    Cloud Run (and any Google Cloud log agent) parses these lines into structured entries with the right
    severity, so warnings and errors can be filtered and alerted on in Cloud Logging.
    """

    def format(self, record: logging.LogRecord) -> str:
        """Serialise the record; exception details are reduced to their type to avoid logging patient text."""
        entry = {
            "severity": record.levelname,
            "message": record.getMessage(),
            "logger": record.name,
            "logging.googleapis.com/sourceLocation": {"file": record.pathname, "line": record.lineno},
        }
        if record.exc_info and record.exc_info[0] is not None:
            entry["error_type"] = record.exc_info[0].__name__
        return json.dumps(entry, ensure_ascii=False)


def configure_logging() -> None:
    """Use Cloud Logging JSON lines when LOG_FORMAT=json (the container default), plain text otherwise."""
    handler = logging.StreamHandler()
    if os.getenv("LOG_FORMAT", "text").lower() == "json":
        handler.setFormatter(CloudLoggingFormatter())
    else:
        handler.setFormatter(logging.Formatter("%(levelname)s %(name)s: %(message)s"))
    logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"), handlers=[handler], force=True)


configure_logging()
logger: Final = logging.getLogger("medbridge")

FRONTEND_OUT_DIR: Final = BASE_DIR / "frontend" / "out"
FRONTEND_NEXT_DIR: Final = FRONTEND_OUT_DIR / "_next"

MAX_FILES: Final = 3
MAX_FILE_BYTES: Final = 5 * 1024 * 1024  # 5 MB per file
ALLOWED_MIME_TYPES: Final = frozenset(
    {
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
)

# Per-client rate limit on the Gemini- and storage-backed endpoints (protects API quota and cost).
RATE_LIMIT_PER_MINUTE: Final = int(os.getenv("RATE_LIMIT_PER_MINUTE", "20"))
RATE_LIMIT_WINDOW_SECONDS: Final = 60.0
RATE_LIMITED_PATHS: Final = frozenset({"/api/analyze", "/api/confirm", "/api/cases"})

CORS_DEV_ORIGINS: Final = ("http://localhost:3000", "http://127.0.0.1:3000")

# The Next.js static export needs inline bootstrap scripts/styles; everything else is same-origin only.
CONTENT_SECURITY_POLICY: Final = (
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
