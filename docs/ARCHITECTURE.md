# Architecture

```
Browser (Next.js static export, 9 languages)
   │  text / photos / PDFs / voice   (multipart, ≤3 files × 5 MB)
   ▼
FastAPI  ── security headers · CORS allow-list · per-IP rate limit · RAM-only uploads
   │
   ├─ Layer 1  Pydantic schema (ExtractedMedicalData)          ◄── Gemini Pass 1: extractor (JSON schema, <UNTRUSTED_INPUT> fenced)
   ├─ Layer 2  Verbatim quote grounding vs. source text        app/grounding.py
   ├─ Layer 3  Independent auditor + trust score               ◄── Gemini Pass 2: auditor
   ├─ Layer 4  Deterministic safety engine (rule table)        app/safety_engine.py (+ drug_catalog.py, vitals.py, locales.py)
   └─ Layer 5  Human confirmation gate → HMAC-signed token
   ▼
Verified outputs: red-flag alerts · SBAR ER handoff · med/allergy checklist · QR emergency card
```

* **Resilient Gemini calls** — model chain `gemini-flash-latest → gemini-flash-lite-latest → gemini-3.5-flash`, 25 s timeout, 40 s budget per pass, auditor degrades to `trust_score=0` instead of failing; demo cases fall back to offline results.
* **Safety engine** — each rule is a small pure function over a shared `_RuleContext` (`DRUG_INTERACTION_RULES`, `RED_FLAG_RULES`), so adding a rule is one function + one table entry.
* **Backend modules** — one concern each: `config` (env, limits, CSP, Cloud Logging JSON), `security` (headers, rate limiter, HMAC tokens), `uploads`, `gemini_pipeline`, `grounding`, `drug_catalog`, `vitals`, `safety_engine`, `handoff` (SBAR, checklist), `routes/cases` + `case_store` (saved links). `main.py` only wires them together. Checked by ruff (pydocstyle, annotations, complexity ≤ 12) and mypy `--strict`.
* **Frontend modules** — `app/page.tsx` holds the step state; behaviour lives in hooks (`useVoiceRecorder`, `useAttachments`, `useBackendStatus`, `useSavedCase`), pure logic in `lib/` (`intake`, `verification`, `api`, `cases`, unit-tested with Vitest), and the verify step is built from small components in `components/verify/`.
* **Localisation** — `app/locales.py` holds alert text, SBAR templates, disclaimers and notices for 9 languages with English fallback; the frontend has `src/lib/i18n.ts` + `src/lib/i18n-extra.ts` with the same fallback rule.
* **Stateless compute, opt-in storage** — no disk, no session store; Cloud Run scales to zero. The only persisted data is a human-confirmed handoff the user explicitly saves, in Cloud Firestore for 24 h (`app/case_store.py`): a TTL policy where billing allows, and delete-on-read everywhere, so an expired handoff is never served. In-memory fallback locally.
