# Changelog

All notable changes to **MedBridge** are documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Governance and engineering documentation: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, `EFFICIENCY.md`, `.pre-commit-config.yaml`, and Architecture Decision Records (`docs/adr/001`–`004`).
- Modularized deterministic safety rule packages (`app/rules/`), localized JSON dictionaries (`app/locales/`), and decomposed Next.js intake/output/verify components and hooks.

### Changed
- Tightened repository modularity, test coverage across rule modules and locale loaders, and eliminated remaining hard-coded UI strings.

## [1.1.0] - 2026-12-10

### Added
- **9-language localization** across backend alerts, SBAR handoffs, and frontend UI: English, Hindi, Telugu, Tamil, Kannada, Malayalam, Marathi, Bengali, and Gujarati, with self-hosted `@fontsource` fonts for strict CSP (`font-src 'self' data:`).
- **Opt-in 24-hour expiring handoff links** backed by Google Cloud Firestore with TTL auto-deletion and delete-on-read enforcement (`app/case_store.py`, `app/routes/cases.py`).
- **CI & static analysis gates:** GitHub Actions CI (`.github/workflows/ci.yml`) running `ruff` (bandit, pydocstyle, McCabe complexity ≤ 12), `mypy --strict`, `pytest --cov` (≥ 85% branch coverage), `pip-audit`, `tsc --noEmit`, `eslint --max-warnings 0` (with `jsx-a11y`), `vitest`, `next build`, `npm audit`, and Docker build; CodeQL & Dependabot workflows.
- **Resilient Gemini pipeline:** shared client reuse, `asyncio.to_thread` execution, 25 s per-call timeout / 40 s pass budget, multi-model fallback chain, and graceful Pass-2 auditor degradation.

### Changed
- Migrated frontend to **Next.js 15 (App Router, TypeScript, Tailwind CSS, `lucide-react`)** with static export (`output: 'export'`) served directly by FastAPI in a single 2-stage Cloud Run container.
- Added per-IP rate limiting, strict CSP headers, and `--session-affinity` in Cloud Run deployment scripts.

## [1.0.0] - 2026-12-09

### Added
- Initial **MedBridge** release for the PromptWars × Macbease Hackathon (*"From Chaos to Action: The Gemini Life Bridge"*).
- **5-Layer Verification Pipeline:** Pydantic v2 schema (`source_quote` required), programmatic source-quote grounding, independent Gemini Flash Auditor pass, deterministic Indian/global clinical safety engine (`Ecosprin`, `Acitrom`, `Augmentin`, `Sorbitrate`, `Suhagra`, `Septran`, `Glycomet`, `Dolo`), and HMAC-SHA256 Human-in-the-Loop Confirm Gate.
- Unlocked **SBAR ER Handoff Summary**, **Medication & Allergy Checklist**, **Red-Flag Alerts**, and pure-Python SVG **QR Emergency Health Card** (`segno`).
- Turnkey Google Cloud Run + Secret Manager deployment scripts (`deploy/deploy_cloud_run.sh`, `deploy/deploy_cloud_run.ps1`).
