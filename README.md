# MedBridge — From Chaos to Action: The Gemini Life Bridge

[![Live Demo](https://img.shields.io/badge/Live%20Demo-medbridge--kyst.onrender.com-46E3B7?logo=render&logoColor=white)](https://medbridge-kyst.onrender.com)
[![Next.js](https://img.shields.io/badge/Frontend-Next.js%20%2B%20TypeScript%20%2B%20Tailwind-000000?logo=nextdotjs&logoColor=white)](#architecture--tech-stack)
[![Gemini Flash](https://img.shields.io/badge/AI-Gemini%20Flash-8E75B2?logo=googlegemini&logoColor=white)](#5-layer-verification-architecture)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI%20%2B%20Pydantic%20v2-009688?logo=fastapi&logoColor=white)](#api-endpoints)
[![Privacy by default](https://img.shields.io/badge/Privacy-Nothing%20stored%20unless%20you%20save-2E7D32)](#storage-opt-in-expiring-handoff-links-google-cloud-firestore)
[![Storage](https://img.shields.io/badge/Storage-Google%20Cloud%20Firestore%20%2B%20TTL-FFA000)](#storage-opt-in-expiring-handoff-links-google-cloud-firestore)

**Live demo:** https://medbridge-kyst.onrender.com (free instance: the first request after idle can take ~50 s to wake). Health: https://medbridge-kyst.onrender.com/health

**MedBridge** turns chaotic, real-world medical inputs — handwritten prescriptions, lab reports, pill-strip photos, voice recordings, and panicked multilingual notes — into **verified, life-saving clinical actions**: an SBAR ER Handoff Summary, Medication & Allergy Checklist, Red-Flag Alerts, and an offline-scannable QR Emergency Health Card.

No action is ever unlocked blindly. Every extracted fact passes through a **5-Layer Verification Pipeline** combining Gemini Flash structured outputs, quote grounding, an independent Gemini Auditor pass, a deterministic Indian + global clinical safety engine, and a cryptographically enforced **Human-in-the-Loop Confirm Gate**.

---

## Problem Statement Alignment

Built for the **PromptWars × Macbease Hackathon** (*"From Chaos to Action: The Gemini Life Bridge"*):

| Hackathon Requirement | MedBridge Implementation |
| --- | --- |
| **Messy Multimodal Inputs** | Accepts images (JPEG/PNG/WEBP), PDFs, audio clips (WEBM/WAV/MP3/OGG/MP4), and free-form multilingual text in a single unified `POST /api/analyze` intake. |
| **Gemini Flash Structured Output** | Uses `google-genai` SDK with `gemini-flash-latest` (configurable via `GEMINI_MODEL`, with automatic fallback) and strict `response_schema` JSON extraction, plus an independent second Gemini Flash Auditor pass. |
| **Verification Before Action** | Enforces a **5-Layer Verification Pipeline** where downstream ER actions remain server-side `locked: true` until the user reviews, optionally edits, and confirms via an HMAC-SHA256 token. |
| **Accessibility, Multilingual & Privacy-first Storage** | **Next.js (App Router, TypeScript, Tailwind CSS)** UI with full **9-language** localization (English, हिन्दी, తెలుగు, தமிழ், ಕನ್ನಡ, മലയാളം, मराठी, বাংলা, ગુજરાતી), WCAG AA contrast, 1-page `@media print`, one-click demo cases, in-memory processing by default, and **opt-in, 24-hour handoff links stored in Google Cloud Firestore** (TTL auto-delete) so the ER team can open a verified case on another device. |
| **Cloud Run + Secret Manager** | 2-stage `Dockerfile` (`node:20-alpine` static export → `python:3.12-slim` non-root `appuser` serving both API and Next.js bundle in a single container) + turnkey Cloud Shell (`sh`) and PowerShell (`ps1`) scripts wiring `GEMINI_API_KEY` from GCP Secret Manager. |

---

## Architecture & Tech Stack

MedBridge deploys as a **single Google Cloud Run container** with zero CORS overhead and zero extra infrastructure:

- **Frontend (`frontend/`):** **Next.js (App Router + TypeScript + Tailwind CSS + `lucide-react`)**, statically exported (`output: 'export'`) into `frontend/out/` during Stage 1 of the Docker build (`node:20-alpine`).
- **Backend (`app/`):** **FastAPI + Pydantic v2 + `google-genai` + `segno`** running on `python:3.12-slim` (Stage 2), serving the Next.js static bundle at `/` (and `/_next`) alongside the stateless `/api/*` verification endpoints.
- **Clinical AI & Safety:** Dual-pass **Gemini Flash** (Structured Extractor + Independent Auditor) paired with a deterministic pure-Python Indian/global pharmacology & multilingual red-flag engine (`app/safety_engine.py`).
- **Security & Ops:** Non-root container (`appuser`), GCP Secret Manager (`gemini-api-key:latest`), HMAC-SHA256 confirm tokens, CSP, per-IP rate limiting, no raw-input persistence, and opt-in expiring Firestore handoff links.
- **Efficiency:** One shared Gemini client (connection reuse), blocking SDK calls run via `asyncio.to_thread` so the server stays responsive, and a slim runtime image without test tooling.

---

## 5-Layer Verification Architecture

```mermaid
flowchart TD
    A["Messy Multimodal Input<br/>(Rx Photo / Lab PDF / Voice / Multilingual Text)"] --> B["Gemini Flash — Pass 1<br/>Structured Clinical Extractor"]
    B --> L1["Layer 1: Pydantic v2 Schema<br/>Strict typed fields + required source_quote"]
    L1 --> L2["Layer 2: Quote Grounding Check<br/>Quote must exist in the submitted input"]
    L2 --> L3["Layer 3: Independent Gemini Auditor<br/>Cross-checks raw input vs Pass 1 JSON<br/>Returns trust_score & discrepancies"]
    L3 --> L4["Layer 4: Deterministic Safety Engine<br/>Indian/Global Brand Normalizer + Drug Interactions<br/>+ Allergy Cross-Reactivity + Multilingual Red Flags"]
    L4 --> L5{"Layer 5: Mandatory Human Confirm Gate<br/>HMAC-SHA256 confirmation_token<br/>Server-side locked: true until user_confirmed=true"}
    L5 -- "User edits & confirms" --> R["Deterministic Safety Recheck<br/>(safety_engine.py on edited data)"]
    R --> OUT["Unlocked Clinical Action Suite<br/>1. SBAR ER Handoff Summary<br/>2. Medication & Allergy Checklist<br/>3. Red-Flag Alerts<br/>4. Offline SVG QR Emergency Health Card"]
```

### Why 5 Layers Matter in Clinical AI
1. **Layer 1 — Strict Pydantic v2 Validation:** Every extracted medication, allergy, condition, vital/lab, and symptom requires a structured schema including a mandatory `source_quote`.
2. **Layer 2 — Programmatic Source-Quote Grounding:** Every extracted item must carry a verbatim `source_quote`, and for text input that quote must actually appear in what the user submitted (Unicode-aware, tolerant of punctuation and spacing; 80% word-overlap fallback). Fabricated quotes are flagged as `quote not found in input`. Quotes taken from attached images, PDFs or audio cannot be string-matched, so Layer 3 audits those.
3. **Layer 3 — Independent Gemini Flash Auditor:** A second, isolated Gemini Flash call receives the original input alongside the Pass 1 JSON to detect hallucinations, dosage ambiguities, unsupported facts, and missing critical info (`trust_score`, `discrepancies`, `missing_critical_info`).
4. **Layer 4 — Deterministic Clinical Safety Engine (`app/safety_engine.py`):** Pure Python, zero-hallucination clinical checks:
   - **Indian & Global Brand-to-Generic Normalizer:** Maps `Ecosprin`/`Disprin` → `aspirin`, `Crocin`/`Dolo` → `paracetamol`, `Augmentin`/`Mox` → `amoxicillin`, `Acitrom`/`Warf` → `warfarin`, `Brufen`/`Combiflam` → `ibuprofen`, `Sorbitrate` → `nitroglycerin`, `Suhagra`/`Viagra` → `sildenafil`, `Septran`/`Bactrim` → `sulfamethoxazole`, `Glycomet` → `metformin`, `Clopilet`, `Pantocid`, `Omez`, `Atorva`, `Telma`, `Voveran`, etc.
   - **Drug-Drug Interactions:** Catches critical pairs including Warfarin + Aspirin/NSAIDs (bleeding), Nitrates + Sildenafil (fatal hypotension), Clopidogrel + Omeprazole (reduced antiplatelet efficacy), duplicate Paracetamol/NSAIDs (overdose), Metformin + elevated creatinine (lactic acidosis risk), ACEi/ARB + NSAID + Diuretic, and SSRI + Tramadol.
   - **Allergy Cross-Reactivity:** Flags Penicillin allergy vs Amoxicillin/Augmentin, Sulfa allergy vs Septran/Sulfamethoxazole, and Aspirin/NSAID allergy vs Ibuprofen/Diclofenac.
   - **Multilingual Red-Flag Detector:** Detects chest pain with radiation/sweating, stroke FAST signs, SpO₂ < 92%, hypertensive crisis (BP ≥ 180/120), hypotension (BP < 90/60), severe fever, and anaphylaxis across English, Hindi (Devanagari + Hinglish), and Telugu (Telugu script + transliterated).
5. **Layer 5 — Mandatory Human Confirm Gate:** `POST /api/analyze` always returns `locked: true` with an HMAC-SHA256 `confirmation_token`. `POST /api/confirm` rejects unconfirmed (`user_confirmed: false`) or tampered tokens (`400`/`403`), re-runs Layer 4 on any user edits, and only then unlocks the ER Handoff Suite and SVG QR Health Card.

---

## Multilingual Support & Built-in Demo Scenarios

MedBridge supports **9 languages** for UI labels, clinical alerts, SBAR handoffs, disclaimers and Gemini output: English (`en`), Hindi (`hi` — हिन्दी), Telugu (`te` — తెలుగు), Tamil (`ta` — தமிழ்), Kannada (`kn` — ಕನ್ನಡ), Malayalam (`ml` — മലയാളം), Marathi (`mr` — मराठी), Bengali (`bn` — বাংলা) and Gujarati (`gu` — ગુજરાતી). Input language is auto-detected from the Unicode script (Marathi is told apart from Hindi by marker words). All alert text lives in one table (`app/locales.py`) with an English fallback, and `tests/test_languages.py` checks every language end to end. The app and ships with **3 one-click demo cases** (`GET /api/demo-cases`):

| Demo Case ID | Language | Clinical Chaos Scenario | Key Safety Catches |
| --- | --- | --- | --- |
| `en_polypharmacy` | English | Elderly patient with messy polypharmacy prescription (`Acitrom`, `Ecosprin`, `Brufen`, `Augmentin`) and documented Penicillin allergy | **CRITICAL** Warfarin + Aspirin/NSAID bleeding risk; **CRITICAL** Penicillin → Augmentin allergy cross-reactivity |
| `hi_chest_pain` | Hindi | Panicked family member reporting chest pain radiating to left arm, heavy sweating, BP `190/115`, `Sorbitrate` + `Suhagra` | **CRITICAL** Nitrate + Sildenafil fatal hypotension; **RED FLAG** Acute Coronary Syndrome & hypertensive crisis |
| `te_allergy_lab` | Telugu | Mixed Telugu + English prescription & lab report (`Septran`, `Glycomet`, `Dolo 650`, `Crocin`, Creatinine `2.4 mg/dL`, Sulfa allergy) | **CRITICAL** Sulfa → Septran cross-reactivity; **HIGH** Metformin + high creatinine lactic acidosis risk; **HIGH** duplicate Paracetamol |

> When `GEMINI_API_KEY` is configured, demo cases run live through Gemini Flash Pass 1 + Pass 2. Without an API key locally, demo cases gracefully fall back to `mode: "demo_fallback"` while still executing deterministic Layers 1, 2, 4, and 5.

---

## Storage: Opt-in, Expiring Handoff Links (Google Cloud Firestore)

A caregiver at home and the ER doctor are rarely on the same device, so a verified handoff has to travel. MedBridge solves this **without accounts and without keeping raw patient data**:

| Data | Where it lives | How long |
| --- | --- | --- |
| Uploaded photos, PDFs, voice notes, raw messy text | RAM only, during the request | Discarded immediately after the response |
| **Verified handoff** (SBAR, checklist, alerts, QR card) | **Google Cloud Firestore**, collection `handoff_cases`, only after the user presses **Save handoff link** | `expires_at` + Firestore **TTL policy** deletes it after **24 h** (`CASE_TTL_HOURS`) |
| "Recent cases on this device" | Browser `localStorage`: link id + delete token only | Until expiry, **Forget**, or **Delete now** |

- **Human-gated and server-built:** `POST /api/cases` takes the same signed, human-confirmed request as `/api/confirm` and **rebuilds the verified output on the server**, so a client can never store arbitrary text, and nothing is saved before the Layer-5 confirmation.
- **Unguessable links, no login:** each case id is 128 random bits (`secrets.token_urlsafe(16)`); ids are format-checked before any lookup.
- **Delete any time:** saving returns a one-time delete token; only its **SHA-256 hash** is stored and compared in constant time (`DELETE /api/cases/{id}` with `X-Delete-Token`).
- **Expiry enforced twice:** reads reject expired cases even before Firestore's TTL sweep runs.
- **Fallback:** without `CASE_STORE=firestore` (local runs, tests), a bounded in-memory store with the same API and expiry is used. `/health` reports which backend is live.

## Security & Privacy Architecture

- **No Raw Input Storage:** Uploaded images, PDFs, audio, and the raw messy text are processed strictly in RAM and discarded immediately after the response; only an explicitly saved, verified handoff is kept (see Storage above).
- **Hardened HTTP Security Headers:** Middleware enforces a `Content-Security-Policy` (same-origin only, `object-src 'none'`, `frame-ancestors 'none'`), `Cache-Control: no-store` on `/api/*`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and a `Permissions-Policy` that only allows the microphone.
- **Rate Limiting:** `POST /api/analyze`, `/api/confirm` and `/api/cases` are limited per client IP (default 20/min, `RATE_LIMIT_PER_MINUTE`) with `429` + `Retry-After`, protecting the Gemini quota.
- **No Error Leakage:** Gemini failures return a generic message; server logs record only the exception type, never patient text.
- **Strict CORS:** only the local Next.js dev origin, `GET/POST/DELETE/OPTIONS`, `Content-Type` and `X-Delete-Token` headers.
- **Strict Upload Guardrails:** Enforces `<= 5 MB` per file, `<= 3` files per request, and strict MIME allowlisting (`JPEG`, `PNG`, `WEBP`, `PDF`, `WEBM`, `WAV`, `MP3`, `OGG`, `MP4`).
- **Cryptographic Confirm Gate:** HMAC-SHA256 `confirmation_token` bound to `analysis_id` using `SESSION_SECRET` (stored in **Secret Manager** on Cloud Run so every instance shares it; an ephemeral random secret locally).
- **No Hardcoded Secrets:** API keys are injected at runtime via environment variables locally or **Google Cloud Secret Manager** (`gemini-api-key:latest`) on Cloud Run.
- **Resilient Gemini Calls:** 25 s timeout per request, then automatic fallback `gemini-flash-latest` → `gemini-flash-lite-latest` → `gemini-3.5-flash` (no sleeps, 40 s per-pass budget). If the auditor pass cannot run, Layer 3 reports `trust_score: 0` and demands manual verification — an audit that did not happen never looks trusted.
- **Non-Root Container:** Docker image runs as unprivileged `appuser` on `python:3.12-slim`.

---

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Serves the MedBridge Next.js static export (`frontend/out/index.html`). |
| `GET` | `/health` | Health check returning `{status, service, model, gemini_configured, stateless, storage, storage_mode, languages}`. |
| `GET` | `/api/demo-cases` | Returns the 3 built-in multilingual demo scenarios (`en_polypharmacy`, `hi_chest_pain`, `te_allergy_lab`). |
| `POST` | `/api/analyze` | `multipart/form-data` (`text`, `language`, `demo_case_id`, `files`, `audio`). Runs Layers 1–4 and returns `locked: true`, `confirmation_token`, `extracted`, and `verification`. |
| `POST` | `/api/confirm` | JSON (`analysis_id`, `confirmation_token`, `user_confirmed`, `language`, `extracted`). Validates token & confirmation, re-runs Layer 4 safety engine on edits, and unlocks `er_handoff_summary` (SBAR), `medication_allergy_checklist`, `red_flag_alerts`, and `qr_health_card` (`data:image/svg+xml;base64,...`). |
| `POST` | `/api/cases` | Opt-in save: same body as `/api/confirm`; rebuilds the verified output server-side and stores it (Firestore) for 24 h. Returns `case_id`, one-time `delete_token`, `expires_at_utc`, `storage_backend`. |
| `GET` | `/api/cases/{case_id}` | Opens a saved, unexpired handoff (`404` when unknown or expired). Shareable as `/?case=<id>`. |
| `DELETE` | `/api/cases/{case_id}` | Deletes a saved handoff; requires header `X-Delete-Token`. |

---

## Quick Start (Local)

```bash
# 1. Create and activate a Python virtual environment
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

# 2. Install backend + test dependencies (runtime image installs only requirements.txt)
pip install -r requirements-dev.txt

# 3. Build the Next.js static frontend (served directly by FastAPI)
cd frontend
npm install
npm run build
cd ..

# 4. Configure environment (optional for demo cases, required for live Gemini)
cp .env.example .env
# Put GEMINI_API_KEY in .env — it is loaded automatically at startup (python-dotenv)
# and is git-ignored. Real environment variables (Render / Cloud Run secrets) take precedence.

# 5. Run the single-server FastAPI + Next.js app
uvicorn app.main:app --reload --port 8080
```

Open **http://localhost:8080** in your browser.  
*(For hot-reload frontend development, run `uvicorn app.main:app --reload --port 8000` in one terminal and `cd frontend && npm run dev` on `http://localhost:3000` in another — CORS for `localhost:3000` is pre-configured.)*

---

## Deploy to Render (live demo)

Live: **https://medbridge-kyst.onrender.com**

The repo ships a [`render.yaml`](render.yaml) Blueprint (Docker, `/health` check, generated `SESSION_SECRET`):

1. Open https://dashboard.render.com/blueprint/new?repo=https://github.com/saxdy7/medbridge-gemini-life-bridge
2. Enter `GEMINI_API_KEY` when prompted and click **Apply**.

Saved handoff links are stored in **Google Cloud Firestore** on Render too: set `FIRESTORE_CREDENTIALS_JSON` to a Firestore-only service-account key (without it the app falls back to the in-memory store). On Cloud Run the runtime service account is used automatically.

## Deploy to Google Cloud Run (with Secret Manager)

### Option A — Google Cloud Shell / Linux / macOS
```bash
chmod +x deploy/deploy_cloud_run.sh
./deploy/deploy_cloud_run.sh YOUR_GCP_PROJECT_ID asia-south1
```

### Option B — Windows PowerShell
```powershell
.\deploy\deploy_cloud_run.ps1 -ProjectId "YOUR_GCP_PROJECT_ID" -Region "asia-south1"
```

Both scripts automatically:
1. Enable `run.googleapis.com`, `cloudbuild.googleapis.com`, `secretmanager.googleapis.com`, `artifactregistry.googleapis.com`, and `firestore.googleapis.com`.
2. Create the **Firestore (Native mode)** database if missing and enable the **TTL policy** on `handoff_cases.expires_at`.
3. Securely prompt for `GEMINI_API_KEY` (if not set in env) and store it in **Secret Manager** (`gemini-api-key`), plus a generated `medbridge-session-secret`.
4. Grant the Cloud Run runtime service account `roles/secretmanager.secretAccessor` and `roles/datastore.user`.
5. Build & deploy from source (`--memory=512Mi --cpu=1 --max-instances=5 --session-affinity`, `CASE_STORE=firestore`, `CASE_TTL_HOURS=24`) and verify `/health`.

### Google services used

| Google service | What MedBridge uses it for | Where |
| --- | --- | --- |
| **Gemini API** (`google-genai`) | Pass 1 multimodal extraction (photos, PDFs, voice, 9 languages) and Pass 2 independent auditor, structured JSON output, 404/429 model fallback | `app/gemini_pipeline.py` |
| **Cloud Firestore** | Opt-in, 24 h expiring handoff links; **live on the Render demo** through a Firestore-only service account (`roles/datastore.user`), ADC on Cloud Run | `app/case_store.py`, `render.yaml` |
| **Cloud Run** | Serverless container hosting with session affinity and scale-to-zero | `deploy/deploy_cloud_run.*`, `cloudbuild.yaml` |
| **Cloud Build + Artifact Registry** | Build, push and deploy pipeline | `cloudbuild.yaml` |
| **Secret Manager** | `GEMINI_API_KEY` and the shared HMAC `SESSION_SECRET` | deploy scripts, `cloudbuild.yaml` |
| **Cloud Logging** | Structured JSON log lines (`severity`, source location, error type only, never patient text) | `app/config.py` |
| **IAM** | Least-privilege service accounts (Secret Accessor, Datastore User) | deploy scripts |

---

## Quality Gates & Evidence

| Area | Evidence |
|---|---|
| CI | `.github/workflows/ci.yml` — ruff lint + format, **mypy --strict**, pytest with **≥85% branch coverage gate**, `pip-audit`, `tsc --noEmit`, ESLint (`--max-warnings 0`), **Vitest** unit tests, `next build`, `npm audit`, Docker build |
| Security scanning | `.github/workflows/codeql.yml` (Python + TypeScript, `security-extended`), Dependabot for pip / npm / Actions |
| Docs & Governance | [SECURITY.md](SECURITY.md) · [ACCESSIBILITY.md](ACCESSIBILITY.md) · [TESTING.md](TESTING.md) · [EFFICIENCY.md](EFFICIENCY.md) · [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [ADRs](docs/adr/001-deterministic-clinical-rules-over-llm-advice.md) · [CONTRIBUTING.md](CONTRIBUTING.md) · [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) · [CHANGELOG.md](CHANGELOG.md) |
| Lint & Hooks | `pyproject.toml` (ruff: bandit `S`, complexity ≤ 12, pylint, bugbear, pydocstyle, annotations; mypy strict), `frontend/eslint.config.mjs`, `.pre-commit-config.yaml`, `.editorconfig` |
| Code layout | Backend: one concern per module (`config`, `security`, `uploads`, `handoff`, `routes/cases`, `case_store`, `gemini_pipeline`, `grounding`, `drug_catalog`, `vitals`, `safety_engine`). Frontend: page state in `app/page.tsx`, behaviour in hooks (`hooks/useVoiceRecorder`, `useAttachments`, `useBackendStatus`, `useSavedCase`), pure logic in `lib/` (`intake`, `verification`, `api`, `cases`), and small presentational components (`components/verify/*`). |

## Running Tests (`pytest` + Vitest)

The full test suite runs deterministically with zero external network calls or live API keys required:

```bash
pytest -v                        # 190 backend tests, ≥85% branch coverage
cd frontend && npm test          # 39 Vitest unit tests for the frontend logic
```

Coverage includes:
- `tests/test_safety_engine.py`: Indian brand normalization, drug-drug interactions, allergy cross-reactivity, and English/Hindi/Telugu red-flag detection.
- `tests/test_api_and_pipeline.py`: All endpoints, mocked Gemini Pass 1 + Pass 2 auditor hallucination detection, HMAC confirm gate enforcement, user-edit safety recheck, and SVG QR card generation.
- `tests/test_security_and_hygiene.py`: CSP and security headers, CORS, rate limiting, no error leakage, 5 MB file limit & MIME rejection, zero-disk-write verification, and secret hygiene.
- `tests/test_case_store.py`: opt-in saved handoffs (memory + Firestore stores, expiry, delete tokens, service-account credentials).
- `tests/test_modules.py`: unit tests for the helper modules (language normalisation, rate limiter, HMAC tokens, upload validation, Cloud Logging formatter).
- `frontend/src/lib/__tests__/*.test.ts`: upload validation, request building, the verification matrix, saved-link storage and API error handling.

---

*Disclaimer: MedBridge is a clinical communication and safety-screening aid designed to assist patients, caregivers, and triage teams. It does not replace licensed medical diagnosis or emergency services.*
