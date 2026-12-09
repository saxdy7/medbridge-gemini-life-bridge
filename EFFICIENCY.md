# Efficiency & Performance Architecture

MedBridge is engineered for low latency, predictable cloud cost, and zero idle footprint on **Google Cloud Run**.

---

## 1. Stateless RAM-First Compute
- **Zero disk I/O per request:** Uploaded images, PDFs, and audio clips (capped at `<= 3` files × `5 MB` each) are validated and forwarded to Gemini strictly from memory buffers — no temp files, no local cleanup cron, and no local disk pressure.
- **Scale-to-zero friendly:** No in-process database or sticky session state is required to hold user uploads. Cloud Run scales cleanly from `0` to `--max-instances=5` (`512Mi` RAM, `1 vCPU`), keeping idle cost at zero.
- **Opt-in persistence only:** Firestore is only touched when a user explicitly saves a confirmed handoff link (`POST /api/cases`), with a 24-hour TTL policy + delete-on-read so storage never grows unbounded.

## 2. Non-Blocking AI Pipeline & Bounded Latency
- **Shared Gemini client:** `app/gemini_pipeline.py` reuses a single `google-genai` HTTP client across requests for TCP/TLS connection pooling.
- **Event-loop isolation:** Blocking Gemini SDK calls run inside `asyncio.to_thread(...)` so `/health`, static asset serving, and concurrent requests stay responsive.
- **Strict timeouts & bounded retries:** Every Gemini call uses a bounded HTTP timeout (`25 s`) and pass budget (`40 s`) with immediate model fallback on `404` (zero wasted sleep) and graceful Pass-2 auditor degradation on upstream `503` load spikes — eliminating multi-minute hangs.
- **Zero-dependency SVG QR generation:** `segno` generates crisp base64 SVG QR cards in pure Python in < 5 ms without Pillow, Cairo, or native C extensions.

## 3. Single-Container Static Next.js Export
- **No separate Node.js SSR server:** `frontend/next.config.mjs` compiles with `output: 'export'`, emitting static HTML/JS/CSS into `frontend/out/`.
- **FastAPI serves both UI and API:** Eliminates a second Cloud Run service, removes inter-service network hops, and avoids runtime CORS preflight overhead in production.
- **2-stage minimal Docker image (`Dockerfile`):**
  - Stage 1 (`node:20-alpine`) installs dependencies and builds `frontend/out`.
  - Stage 2 (`python:3.12-slim`) installs only production `requirements.txt` (excluding `pytest`, `ruff`, `mypy`, `requirements-dev.txt`, and `node_modules`) and copies only `app/` + `frontend/out/`.

## 4. Measured Footprint

| Artifact | Measured Size | Notes |
| --- | --- | --- |
| Git tracked repository | **~0.88 MB** | Well under the 10 MB hackathon limit; excludes `.venv`, `node_modules`, `.next`, `out`. |
| `frontend/out/` total static export | **2.95 MB** | Includes self-hosted `@fontsource` WOFF2 fonts for all 9 Indian scripts so CSP enforces `font-src 'self' data:` with zero external font requests. |
| Frontend JS chunks (uncompressed) | **1.00 MB** | Next.js code-split chunks; served with long-lived caching under `/_next/static/`. |
| Frontend CSS (uncompressed) | **44.2 KB** | Purged Tailwind CSS bundle including light/dark themes and `@media print` stylesheet. |
| Cloud Run container limits | **512 MiB / 1 vCPU** | `--max-instances=5`, `--session-affinity`, scales to 0 when idle. |
