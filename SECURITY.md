# Security Policy

MedBridge handles sensitive clinical input, so it is built to **store nothing** and to **trust no input**.

## Reporting a vulnerability
Please open a private GitHub security advisory on this repository. Do not file public issues for vulnerabilities.

## Controls (each one is in code and covered by tests)

| Threat | Control | Where |
|---|---|---|
| Patient data at rest | Raw uploads/text are read into RAM only (no disk writes, no patient text in logs). Only a human-confirmed, server-rebuilt handoff is stored, and only when the user presses Save: Firestore, 24 h TTL, 128-bit unguessable id, delete token kept as SHA-256 hash | `app/main.py` `_read_and_validate_upload`, `save_verified_case`; `app/case_store.py` |
| Saved-case abuse | Save requires the HMAC confirmation token + `user_confirmed`; content is rebuilt server-side (no arbitrary client text); per-IP rate limit; ids format-checked before lookup | `app/main.py`, `tests/test_case_store.py` |
| Prompt injection | All user text, OCR, filenames and media are fenced inside `<UNTRUSTED_INPUT>` blocks; any delimiter the user types is neutralised; both Gemini passes carry an explicit "data, never instructions" guard | `app/gemini_pipeline.py`, `tests/test_prompt_injection.py` |
| AI hallucination reaching patients | 5 layers: Pydantic schema, verbatim quote grounding, independent Gemini auditor, deterministic safety engine, human confirmation gate | `app/safety_engine.py`, `app/main.py` |
| Tampering with confirmed outputs | HMAC-SHA256 confirm token, compared in constant time (`hmac.compare_digest`) | `app/main.py` |
| Malicious uploads | Max 3 files, 5 MB each (read capped at limit + 1 byte), MIME allow-list | `app/main.py` |
| Abuse / cost attacks | Per-IP sliding-window rate limit on `/api/*` (default 20/min), 25 s Gemini timeout, 40 s budget per pass | `app/main.py`, `app/gemini_pipeline.py` |
| XSS / clickjacking / sniffing | Strict `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cache-Control: no-store` on API responses | `app/main.py` security-headers middleware |
| Cross-origin calls | CORS allow-list (no wildcard) | `app/main.py` |
| Secrets | `GEMINI_API_KEY` only from environment / Secret Manager; `.env` is git-ignored and loaded with `override=False` | `.gitignore`, `deploy/` |
| Vulnerable dependencies | `pip-audit --strict` and `npm audit` in CI, CodeQL `security-extended`, Dependabot | `.github/` |
| Insecure code patterns | Ruff with the bandit (`S`) rule set enforced in CI | `pyproject.toml` |

## Clinical safety
MedBridge is clinical decision **support** only. Every screen and every SBAR handoff carries a disclaimer, and the
results screen has one-tap `tel:112` / `tel:108` emergency call buttons.
