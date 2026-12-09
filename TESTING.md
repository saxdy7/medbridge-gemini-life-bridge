# Testing

```powershell
pip install -r requirements-dev.txt
pytest --cov=app --cov-branch --cov-report=term-missing   # 155 tests, ~92% branch coverage (CI gate: 85%)
ruff check app tests ; ruff format --check app tests ; mypy
cd frontend ; npx tsc --noEmit ; npm run lint ; npm test ; npm run build   # 30 Vitest tests
```

| Suite | Covers |
|---|---|
| `tests/test_safety_engine.py` | Indian brand → generic normalisation, drug-drug interactions, allergy cross-reactivity, red flags (ACS, stroke, anaphylaxis, hypoxia, BP crisis, fever) |
| `tests/test_api_and_pipeline.py` | All endpoints, upload limits, rate limiting, HMAC confirm token, Gemini fallback chain / timeouts / 503 degradation (Gemini fully mocked) |
| `tests/test_languages.py` | All 9 languages: every locale table complete, no invented placeholders, localised alerts, end-to-end demo analysis per language, script-based language detection |
| `tests/test_prompt_injection.py` | Untrusted-input fencing, delimiter break-out attempts, filename sanitisation |
| `tests/test_case_store.py` | Opt-in saved handoffs: memory and Firestore stores, expiry (incl. delete-on-read), delete tokens, service-account credentials, API save/open/delete |
| `tests/test_modules.py` | Helper modules: language normalisation, rate limiter, HMAC tokens, MIME/upload validation, checklist ordering, Cloud Logging JSON formatter |
| `frontend/src/lib/__tests__/` (Vitest) | Upload validation, recording length, multipart request building, blank-row cleanup, verification matrix, saved-link storage, API error handling |
| `tests/test_security_and_hygiene.py` | Security headers + CSP, CORS allow-list, upload size/MIME/count limits, no files written to disk, no hard-coded API keys, rate limiting, Gemini errors never leak details |

Live Gemini is never called in tests (`GEMINI_API_KEY` is removed by an autouse fixture), and Firestore is forced off (`CASE_STORE=memory`), so the suite is fast (~20 s) and deterministic.
Manual live checks use the sample files in `test-inputs/` (prescription PDF, lab PDF, Hinglish note, phone photo).
