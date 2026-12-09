# Contributing to MedBridge

Thank you for helping improve **MedBridge**. Because MedBridge assists with emergency clinical handoffs, we maintain strict standards for type safety, deterministic verification, security, and accessibility.

---

## Development Setup

### Prerequisites
- Python **3.11+** (3.12 recommended)
- Node.js **20+** and npm
- Optional: `pre-commit` (`pip install pre-commit`)

### Backend
```bash
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS / Linux:      source .venv/bin/activate

pip install -r requirements-dev.txt
cp .env.example .env  # never commit .env or any real API key
uvicorn app.main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm ci
npm run dev   # http://localhost:3000 (CORS pre-configured for localhost:8000)
```

To build the static export served directly by FastAPI:
```bash
cd frontend && npm run build
```

### Pre-commit Hooks
```bash
pre-commit install
pre-commit run --all-files
```

---

## Quality Gates (Required Before Merging)

Every change must pass the exact checks enforced in `.github/workflows/ci.yml`:

### Backend
```bash
ruff check app tests
ruff format --check app tests
mypy
pytest --cov=app --cov-branch --cov-report=term-missing --cov-fail-under=85
```
- **Complexity & style:** McCabe complexity `<= 12`, max 6 arguments, Google-style docstrings on every public module/class/function, and full strict type annotations (`mypy --strict`).
- **Clinical rules:** Never move deterministic drug-interaction, allergy cross-reactivity, or red-flag logic into an LLM prompt. Add pure functions to `app/rules/` with unit tests in `tests/`.

### Frontend
```bash
cd frontend
npx tsc --noEmit
npm run lint          # eslint . --max-warnings 0 (includes jsx-a11y)
npm test              # vitest run
npm run build         # static export to frontend/out/
```
- **No `dangerouslySetInnerHTML`** and no unescaped HTML rendering.
- **No hard-coded UI strings:** Add new labels to all 9 language dictionaries under `frontend/src/lib/i18n` (English fallback is required).
- **Accessibility:** Preserve WCAG AA contrast, semantic landmarks, keyboard navigation, `aria-live` announcements, and the 1-page `@media print` stylesheet.

---

## Security & Privacy Rules
- **Never commit secrets** (`.env`, `AIza...`, `AQ....`, service account JSON keys).
- **Never write raw user uploads or unconfirmed PHI to disk.** Keep request processing strictly in memory; only explicitly user-confirmed handoffs may be saved via `app/case_store.py` (24-hour TTL).
- See [SECURITY.md](SECURITY.md) for vulnerability disclosure.

## Commit & Pull Request Guidelines
- Write short, imperative commit messages summarizing *why* the change was made.
- Keep pull requests focused on a single concern and include unit tests for any new clinical rule, API route, or UI behavior.
- Read and follow our [Code of Conduct](CODE_OF_CONDUCT.md).
