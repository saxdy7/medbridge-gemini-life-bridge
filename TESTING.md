# Testing

```powershell
pip install -r requirements-dev.txt
pytest --cov=app --cov-branch --cov-report=term-missing   # 119 tests, ~89% branch coverage (CI gate: 85%)
ruff check app tests ; ruff format --check app tests
cd frontend ; npx tsc --noEmit ; npm run build
```

| Suite | Covers |
|---|---|
| `tests/test_safety_engine.py` | Indian brand → generic normalisation, drug-drug interactions, allergy cross-reactivity, red flags (ACS, stroke, anaphylaxis, hypoxia, BP crisis, fever) |
| `tests/test_api_and_pipeline.py` | All endpoints, upload limits, rate limiting, HMAC confirm token, Gemini fallback chain / timeouts / 503 degradation (Gemini fully mocked) |
| `tests/test_languages.py` | All 9 languages: every locale table complete, no invented placeholders, localised alerts, end-to-end demo analysis per language, script-based language detection |
| `tests/test_prompt_injection.py` | Untrusted-input fencing, delimiter break-out attempts, filename sanitisation |
| `tests/test_security_and_hygiene.py` | Security headers + CSP, CORS allow-list, upload size/MIME/count limits, no files written to disk, no hard-coded API keys, rate limiting, Gemini errors never leak details |

Live Gemini is never called in tests (`GEMINI_API_KEY` is removed by an autouse fixture), so the suite is fast (~12 s) and deterministic.
Manual live checks use the sample files in `test-inputs/` (prescription PDF, lab PDF, Hinglish note, phone photo).
