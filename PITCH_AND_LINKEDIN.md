# MedBridge — Pitch Deck Outline & LinkedIn Announcement

---

## 3-Minute Top-10 Pitch Deck Outline

**Title:** MedBridge — From Chaos to Action: The Gemini Life Bridge  
**Format:** 6 crisp slides · 180 seconds total · Live demo at the center

### Slide 1 — The Chaos (0:00–0:25)
- **Hook:** In an ER waiting room, a panicked caregiver holds three crumpled handwritten prescriptions, a lab report, and a phone with voice notes — often in Hindi or Telugu, while the triage nurse speaks English.
- **The Gap:** Generic AI wrappers read a prescription and dump unverified advice. In healthcare, a single hallucinated dosage or missed drug interaction (`Sorbitrate + Suhagra`, `Acitrom + Ecosprin`, `Penicillin allergy + Augmentin`) is life-threatening.
- **Thesis:** Emergency AI needs **verification before action**, not blind generation.

### Slide 2 — Introducing MedBridge (0:25–0:45)
- **One-liner:** MedBridge turns chaotic multimodal medical inputs (Rx photos, lab PDFs, voice clips, multilingual notes) into a **verified ER Handoff Suite** in seconds.
- **Outputs (Unlocked Only After Verification):**
  1. SBAR ER Handoff Summary (Situation, Background, Assessment, Recommendation)
  2. Medication & Allergy Checklist (with Indian brand → generic resolution)
  3. Red-Flag Triage Alerts
  4. Offline-scannable SVG QR Emergency Health Card

### Slide 3 — Live Demo Flow (0:45–1:45)
- **Step 1 (Intake):** Click the Hindi Chest Pain scenario (`hi_chest_pain`) or upload a messy prescription photo in English/Hindi/Telugu.
- **Step 2 (5-Layer Inspection):** Show Gemini 2.5 Flash Pass 1 structured extraction + verbatim source quotes + Pass 2 independent Gemini Auditor trust score + Layer 4 deterministic alerts catching **Sorbitrate + Suhagra fatal hypotension** and **BP 190/115 ACS red flag**.
- **Step 3 (The Confirm Gate):** Point out that ER actions are **cryptographically locked** (`locked: true`). Edit/verify a field, check **"I confirm"**, and click **Unlock Clinical Actions**.
- **Step 4 (Action):** Watch the SBAR Handoff, Medication/Allergy Checklist, Red-Flag Alerts, and scannable **QR Emergency Health Card** unlock instantaneously — with zero data saved to disk.

### Slide 4 — Our Differentiator: 5-Layer Verification Pipeline (1:45–2:20)
1. **Layer 1 (Pydantic v2):** Strict typed clinical schema with mandatory `source_quote` on every item.
2. **Layer 2 (Quote Grounding):** Programmatic check flagging any ungrounded fact.
3. **Layer 3 (Gemini Flash Auditor):** Independent second LLM pass auditing raw input vs. Pass 1 JSON for hallucinations and dosage ambiguities.
4. **Layer 4 (Deterministic Safety Engine):** Pure-Python Indian + global brand normalizer (`Ecosprin`, `Dolo`, `Augmentin`, `Acitrom`, `Sorbitrate`, `Suhagra`, `Septran`, `Glycomet`), drug-drug interaction rules, allergy cross-reactivity, and English/Hindi/Telugu red-flag detector.
5. **Layer 5 (Human Confirm Gate):** HMAC-SHA256 token + mandatory confirmation + safety recheck on user edits before unlocking any action.

### Slide 5 — Architecture, Privacy & Cloud Run Readiness (2:20–2:45)
- **Zero-Storage Privacy:** 100% stateless in-memory processing, `Cache-Control: no-store`, strict 5 MB/MIME validation, zero database or disk writes.
- **Google Cloud Native:** Containerized FastAPI (`python:3.12-slim`, non-root user) deployed on **Google Cloud Run (`asia-south1`)** with `GEMINI_API_KEY` secured in **Secret Manager**.
- **Verified Quality:** Automated `pytest` suite covering clinical rules, mocked Gemini auditor hallucination catches, confirm-gate security, and hygiene.

### Slide 6 — Impact & Close (2:45–3:00)
- **Impact:** Bridges language barriers (English, Hindi, Telugu), catches silent polypharmacy & allergy traps in Indian prescriptions, and gives ER clinicians an instant SBAR handoff + QR card.
- **Closing line:** *"MedBridge doesn't ask you to trust AI blindly — it verifies every fact across 5 layers before turning medical chaos into life-saving action."*

---

## Ready-to-Post LinkedIn Submission Announcement

> Excited to share **MedBridge** — our submission for **PromptWars × Macbease** on **Hack2Skill** (*"From Chaos to Action: The Gemini Life Bridge"*)!
>
> In a medical emergency, families don't arrive with clean EHRs — they arrive with crumpled prescriptions, lab PDFs, pill strips, and panicked voice notes in English, Hindi, or Telugu. Generic AI chatbots aren't safe here: one hallucinated dose or missed drug interaction can cost a life.
>
> Built rapidly with **Google Antigravity**, **Gemini 2.5 Flash**, and **Google Cloud Run**, **MedBridge** turns messy multimodal medical inputs into a verified ER Handoff Suite using a **5-Layer Verification Pipeline**:
>
> 1️⃣ **Strict Pydantic v2 Schema** requiring verbatim `source_quote` evidence for every fact  
> 2️⃣ **Programmatic Quote Grounding** to flag ungrounded claims  
> 3️⃣ **Independent Gemini 2.5 Flash Auditor Pass** cross-checking raw inputs against extracted JSON  
> 4️⃣ **Deterministic Clinical Safety Engine** normalizing Indian & global brands (`Ecosprin`, `Acitrom`, `Augmentin`, `Sorbitrate`, `Suhagra`, `Septran`, `Glycomet`, `Dolo`) and catching critical drug interactions, allergy cross-reactivity, and multilingual red flags  
> 5️⃣ **Mandatory Human-in-the-Loop Confirm Gate** (HMAC-SHA256 token) — clinical actions stay server-side locked until reviewed and confirmed!
>
> Once confirmed, MedBridge unlocks an **SBAR ER Handoff Summary**, **Medication & Allergy Checklist**, **Red-Flag Alerts**, and an offline-scannable **SVG QR Emergency Health Card** — all with **zero-storage privacy** (strictly in-memory, nothing written to disk) and secrets managed via **Google Cloud Secret Manager**.
>
> 🔗 **Live Demo (Cloud Run):** `[INSERT_CLOUD_RUN_URL]`  
> 💻 **GitHub Repo:** `[INSERT_GITHUB_URL]`  
> 🎥 **Demo Video:** `[INSERT_VIDEO_URL]`
>
> Huge thanks to **PromptWars**, **Macbease**, and **Hack2Skill** for the challenge! Would love your feedback in the comments.
>
> #PromptWars #Macbease #Hack2Skill #GoogleAntigravity #GeminiAPI #GoogleCloudRun #HealthTech #ResponsibleAI #ClinicalAI #BuildWithGemini
