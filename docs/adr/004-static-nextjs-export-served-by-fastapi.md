# ADR 004: Static Next.js Export Served Directly by FastAPI

- **Status:** Accepted
- **Date:** 2026-12-09

## Context
MedBridge uses Next.js (App Router, TypeScript, Tailwind CSS) for a responsive, accessible 9-language clinical UI and FastAPI (Python 3.12) for Gemini multimodal orchestration and deterministic safety rules. Hosting them as two separate Cloud Run services would double cold-start latency, complicate IAM/CORS configuration, and increase deployment friction for judges and contributors.

## Decision
Configure Next.js with `output: 'export'` (`frontend/next.config.mjs`) and build everything in a **2-stage `Dockerfile`**:
- **Stage 1 (`node:20-alpine`):** Runs `npm ci && npm run build` to emit static assets into `frontend/out/`.
- **Stage 2 (`python:3.12-slim`):** Installs only production Python dependencies (`requirements.txt`), copies `app/` and `frontend/out/`, and runs FastAPI as non-root `appuser`. FastAPI serves `/` and `/_next/*` directly alongside `/api/*` and `/health`.
- For local hot-reload development (`next dev` on port 3000), `CORSMiddleware` allows `http://localhost:3000` and `http://127.0.0.1:3000`.

## Consequences
- **Positive:** Single Cloud Run service, single URL, zero production CORS preflight overhead, strict same-origin CSP (`font-src 'self' data:` with self-hosted `@fontsource` fonts), and scale-to-zero cost efficiency.
- **Trade-off:** Next.js Server Actions and dynamic SSR routes are unavailable; not needed because all clinical logic and state live in FastAPI endpoints and client-side step state.
