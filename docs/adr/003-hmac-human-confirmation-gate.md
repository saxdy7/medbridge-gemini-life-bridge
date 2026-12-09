# ADR 003: Server-Enforced HMAC Human Confirmation Gate

- **Status:** Accepted
- **Date:** 2026-12-09

## Context
Emergency users under stress may copy or share raw AI output without checking for misread dosages or missed allergies. A frontend-only confirmation modal can be bypassed or accidentally skipped, leaving no server-side guarantee that clinical outputs were reviewed.

## Decision
Enforce **Layer 5 (Human-in-the-Loop Confirmation)** on the backend (`app/security.py`, `app/main.py`):
- `POST /api/analyze` always returns `locked: true` along with an **HMAC-SHA256 `confirmation_token`** bound to `analysis_id` (signed with `SESSION_SECRET` or an ephemeral in-memory secret, requiring zero database state).
- `POST /api/confirm` requires both `user_confirmed: true` and a valid `confirmation_token` (returning HTTP `400`/`403` otherwise).
- Users may edit medications, allergies, or patient fields inline before confirming; `POST /api/confirm` **re-runs the deterministic Layer-4 safety engine** on the edited payload before unlocking the SBAR ER Handoff Summary, Medication & Allergy Checklist, Red-Flag Alerts, and SVG QR Emergency Health Card.

## Consequences
- **Positive:** Cryptographically enforces verification before action without storing unconfirmed PHI in a database; user edits immediately update safety alerts.
- **Trade-off:** Multi-instance Cloud Run deployments without a shared `SESSION_SECRET` need `--session-affinity` (enabled in `deploy/deploy_cloud_run.sh` and `.ps1`) so `/api/analyze` and `/api/confirm` hit the same container.
