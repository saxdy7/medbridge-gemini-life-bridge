"""Runtime configuration: environment loading, paths, upload limits and HTTP security policy."""

from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Final

from dotenv import load_dotenv

BASE_DIR: Final = Path(__file__).resolve().parent.parent

# Local development reads GEMINI_API_KEY etc. from a git-ignored .env file.
# Real environment variables (Cloud Run / Render secrets) always take precedence.
load_dotenv(BASE_DIR / ".env", override=False)

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"), format="%(levelname)s %(name)s: %(message)s")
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
