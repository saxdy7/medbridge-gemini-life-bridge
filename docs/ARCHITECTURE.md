# Architecture

```
Browser (Next.js static export, 9 languages)
   │  text / photos / PDFs / voice   (multipart, ≤3 files × 5 MB)
   ▼
FastAPI  ── security headers · CORS allow-list · per-IP rate limit · RAM-only uploads
   │
   ├─ Layer 1  Pydantic schema (ExtractedMedicalData)          ◄── Gemini Pass 1: extractor (JSON schema, <UNTRUSTED_INPUT> fenced)
   ├─ Layer 2  Verbatim quote grounding vs. source text
   ├─ Layer 3  Independent auditor + trust score               ◄── Gemini Pass 2: auditor
   ├─ Layer 4  Deterministic safety engine (rule table)        app/safety_engine.py + app/locales.py
   └─ Layer 5  Human confirmation gate → HMAC-signed token
   ▼
Verified outputs: red-flag alerts · SBAR ER handoff · med/allergy checklist · QR emergency card
```

* **Resilient Gemini calls** — model chain `gemini-flash-latest → gemini-flash-lite-latest → gemini-3.5-flash`, 25 s timeout, 40 s budget per pass, auditor degrades to `trust_score=0` instead of failing; demo cases fall back to offline results.
* **Safety engine** — each rule is a small pure function over a shared `_RuleContext` (`DRUG_INTERACTION_RULES`, `RED_FLAG_RULES`), so adding a rule is one function + one table entry.
* **Localisation** — `app/locales.py` holds alert text, SBAR templates, disclaimers and notices for 9 languages with English fallback; the frontend has `src/lib/i18n.ts` + `src/lib/i18n-extra.ts` with the same fallback rule.
* **Stateless compute, opt-in storage** — no disk, no session store; Cloud Run scales to zero. The only persisted data is a human-confirmed handoff the user explicitly saves, in Cloud Firestore with a 24 h TTL (`app/case_store.py`, in-memory fallback locally).
