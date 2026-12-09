/**
 * MedBridge Frontend Controller (Vanilla JS, Zero Dependencies, XSS-Safe)
 * Connects to FastAPI endpoints:
 *   GET  /health
 *   GET  /api/demo-cases
 *   POST /api/analyze  (FormData: text, language, demo_case_id, files, audio)
 *   POST /api/confirm  (JSON: analysis_id, confirmation_token, user_confirmed, language, extracted)
 */
(function () {
  "use strict";

  const MAX_FILES = 3;
  const MAX_FILE_BYTES = 5 * 1024 * 1024;
  const ALLOWED_FILE_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf"
  ]);

  const state = {
    currentStep: 1,
    activeOutputTab: "panel-alerts",
    files: [], // { file, objectUrl }
    audioBlob: null,
    audioUrl: null,
    mediaRecorder: null,
    audioChunks: [],
    recordStartTs: 0,
    recordTimerId: null,
    loadingTimerIds: [],
    demoCases: [],
    selectedDemoId: null,
    health: null,
    analysis: null, // AnalyzeResponse
    extracted: null, // Editable deep copy of analysis.extracted
    confirmed: null // ConfirmResponse
  };

  function t(key, params) {
    return window.MedBridgeI18n ? window.MedBridgeI18n.t(key, params) : key;
  }

  function getLang() {
    return window.MedBridgeI18n ? window.MedBridgeI18n.getLang() : "en";
  }

  function $(id) {
    return document.getElementById(id);
  }

  function clearEl(el) {
    while (el && el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function announce(message) {
    const live = $("live-status");
    if (live) {
      live.textContent = "";
      window.setTimeout(function () {
        live.textContent = message;
      }, 30);
    }
  }

  function showAlert(message, type) {
    const banner = $("alert-banner");
    const textEl = $("alert-banner-text");
    if (!banner || !textEl) return;
    banner.className = "alert-banner " + (type || "error");
    textEl.textContent = message;
    banner.classList.remove("hidden");
  }

  function hideAlert() {
    const banner = $("alert-banner");
    if (banner) banner.classList.add("hidden");
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  }

  function formatDuration(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  function severityBadgeClass(sev) {
    const s = String(sev || "").toUpperCase();
    if (s === "CRITICAL" || s === "RED_IMMEDIATE") return "badge-critical";
    if (s === "HIGH" || s === "ORANGE_URGENT" || s === "YELLOW_DELAYED") return "badge-high";
    if (s === "VERIFIED" || s === "GREEN_STANDARD" || s === "NORMAL" || s === "PASS") return "badge-verified";
    return "badge-info";
  }

  function createQuotePill(quote) {
    const trimmed = String(quote || "").trim();
    const pill = el("div", "quote-pill" + (trimmed ? "" : " ungrounded"));
    const label = el("strong", "", t("sourceQuoteLabel") + ":");
    pill.appendChild(label);
    const content = el("span", "", trimmed ? "“" + trimmed + "”" : t("ungroundedBadge"));
    pill.appendChild(content);
    return pill;
  }

  /* =========================
   * Navigation & Step Rail
   * ========================= */
  function goToStep(stepNum) {
    state.currentStep = stepNum;
    [1, 2, 3].forEach(function (n) {
      const section = $("step-" + n);
      if (section) {
        section.classList.toggle("hidden", n !== stepNum);
      }
    });
    updateProgressRail();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateProgressRail() {
    const r1 = $("rail-step-1");
    const r2 = $("rail-step-2");
    const r3 = $("rail-step-3");
    const lockTag = $("rail-step-3-lock");

    const hasAnalysis = Boolean(state.analysis);
    const hasConfirmed = Boolean(state.confirmed);

    [r1, r2, r3].forEach(function (btn) {
      if (!btn) return;
      btn.classList.remove("active", "completed", "clickable");
      btn.removeAttribute("aria-current");
    });

    if (r1) {
      r1.disabled = false;
      r1.classList.add("clickable");
      if (state.currentStep === 1) {
        r1.classList.add("active");
        r1.setAttribute("aria-current", "step");
      } else {
        r1.classList.add("completed");
      }
    }

    if (r2) {
      r2.disabled = !hasAnalysis;
      if (hasAnalysis) r2.classList.add("clickable");
      if (state.currentStep === 2) {
        r2.classList.add("active");
        r2.setAttribute("aria-current", "step");
      } else if (hasConfirmed) {
        r2.classList.add("completed");
      }
    }

    if (r3) {
      r3.disabled = !hasConfirmed;
      if (hasConfirmed) r3.classList.add("clickable");
      if (state.currentStep === 3) {
        r3.classList.add("active");
        r3.setAttribute("aria-current", "step");
      } else if (hasConfirmed) {
        r3.classList.add("completed");
      }
    }

    if (lockTag) {
      lockTag.textContent = hasConfirmed ? t("statusConfirmed") : t("statusLocked");
    }
  }

  /* =========================
   * Health & Demo Cases
   * ========================= */
  async function checkHealth() {
    const pill = $("health-pill");
    const text = $("health-pill-text");
    if (!pill || !text) return;

    try {
      const res = await fetch("/health", { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      state.health = data;
      pill.classList.remove("live", "demo", "error");
      if (data.gemini_configured) {
        pill.classList.add("live");
        text.textContent = t("healthGeminiLive");
      } else {
        pill.classList.add("demo");
        text.textContent = t("healthDemoReady");
      }
    } catch (_err) {
      pill.classList.remove("live", "demo");
      pill.classList.add("error");
      text.textContent = t("healthUnavailable");
    }
  }

  async function loadDemoCases() {
    const grid = $("demo-cases-grid");
    if (!grid) return;

    try {
      const res = await fetch("/api/demo-cases", { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      state.demoCases = Array.isArray(data.cases) ? data.cases : [];
      renderDemoCases();
    } catch (_err) {
      clearEl(grid);
      grid.appendChild(el("p", "card-hint", t("demoUnavailable")));
    }
  }

  function renderDemoCases() {
    const grid = $("demo-cases-grid");
    if (!grid) return;
    clearEl(grid);

    if (!state.demoCases.length) {
      grid.appendChild(el("p", "card-hint", t("demoUnavailable")));
      return;
    }

    state.demoCases.forEach(function (c) {
      const btn = el("button", "demo-card");
      btn.type = "button";

      const top = el("div", "demo-card-top");
      top.appendChild(el("span", "lang-tag", String(c.language || "en").toUpperCase()));
      if (c.input_type) {
        top.appendChild(el("span", "badge badge-neutral", c.input_type));
      }
      btn.appendChild(top);

      const middle = el("div");
      middle.appendChild(el("div", "demo-card-title", c.title || c.id));
      middle.appendChild(el("p", "demo-card-sub", c.subtitle || ""));
      btn.appendChild(middle);

      btn.appendChild(el("span", "demo-card-cta", t("demoRunBtn") + " →"));

      btn.addEventListener("click", function () {
        const notesEl = $("notes-input");
        if (notesEl) notesEl.value = c.input_text || "";
        state.selectedDemoId = c.id;
        if (c.language && window.MedBridgeI18n) {
          window.MedBridgeI18n.setLang(c.language);
          refreshTranslatedDynamicUI();
        }
        runAnalyze(c.id);
      });

      grid.appendChild(btn);
    });
  }

  /* =========================
   * File Upload Handling
   * ========================= */
  function addFiles(fileList) {
    hideAlert();
    const incoming = Array.from(fileList || []);
    for (let i = 0; i < incoming.length; i += 1) {
      const f = incoming[i];
      if (state.files.length >= MAX_FILES) {
        showAlert(t("uploadMaxError"), "error");
        break;
      }
      if (!ALLOWED_FILE_TYPES.has(f.type)) {
        showAlert(t("uploadTypeError", { name: f.name }), "error");
        continue;
      }
      if (f.size > MAX_FILE_BYTES) {
        showAlert(t("uploadSizeError", { name: f.name }), "error");
        continue;
      }
      const objectUrl = f.type.startsWith("image/") ? URL.createObjectURL(f) : null;
      state.files.push({ file: f, objectUrl: objectUrl });
    }
    renderFileChips();
  }

  function removeFileAt(index) {
    const removed = state.files.splice(index, 1)[0];
    if (removed && removed.objectUrl) {
      URL.revokeObjectURL(removed.objectUrl);
    }
    renderFileChips();
  }

  function clearAllFiles() {
    state.files.forEach(function (entry) {
      if (entry.objectUrl) URL.revokeObjectURL(entry.objectUrl);
    });
    state.files = [];
    const input = $("file-input");
    if (input) input.value = "";
    renderFileChips();
  }

  function renderFileChips() {
    const container = $("file-chips");
    if (!container) return;
    clearEl(container);

    state.files.forEach(function (entry, idx) {
      const chip = el("div", "file-chip");
      if (entry.objectUrl) {
        const img = document.createElement("img");
        img.className = "file-thumb";
        img.src = entry.objectUrl;
        img.alt = entry.file.name;
        chip.appendChild(img);
      } else {
        chip.appendChild(el("div", "file-icon-box", "PDF"));
      }

      const meta = el("div", "file-meta");
      meta.appendChild(el("div", "file-name", entry.file.name));
      meta.appendChild(el("div", "file-size", formatBytes(entry.file.size)));
      chip.appendChild(meta);

      const rmBtn = el("button", "btn btn-secondary btn-sm", "×");
      rmBtn.type = "button";
      rmBtn.setAttribute("aria-label", t("removeFile") + ": " + entry.file.name);
      rmBtn.addEventListener("click", function () {
        removeFileAt(idx);
      });
      chip.appendChild(rmBtn);

      container.appendChild(chip);
    });
  }

  /* =========================
   * Voice Recorder (MediaRecorder)
   * ========================= */
  function stopRecordingTimer() {
    if (state.recordTimerId) {
      window.clearInterval(state.recordTimerId);
      state.recordTimerId = null;
    }
  }

  function clearVoiceNote() {
    stopRecordingTimer();
    if (state.mediaRecorder && state.mediaRecorder.state === "recording") {
      try {
        state.mediaRecorder.stop();
      } catch (_e) {
        // ignore
      }
    }
    if (state.audioUrl) {
      URL.revokeObjectURL(state.audioUrl);
      state.audioUrl = null;
    }
    state.audioBlob = null;
    state.audioChunks = [];

    const preview = $("voice-preview");
    const clearBtn = $("voice-clear-btn");
    const timer = $("voice-timer");
    const status = $("voice-status");
    const toggleBtn = $("voice-toggle-btn");

    if (preview) {
      preview.src = "";
      preview.classList.add("hidden");
    }
    if (clearBtn) clearBtn.classList.add("hidden");
    if (timer) {
      timer.textContent = "00:00";
      timer.classList.remove("recording");
    }
    if (status) status.textContent = t("voiceReady");
    if (toggleBtn) toggleBtn.textContent = t("voiceStart");
  }

  async function toggleVoiceRecording() {
    const toggleBtn = $("voice-toggle-btn");
    const timer = $("voice-timer");
    const status = $("voice-status");
    const preview = $("voice-preview");
    const clearBtn = $("voice-clear-btn");

    if (state.mediaRecorder && state.mediaRecorder.state === "recording") {
      state.mediaRecorder.stop();
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
      if (status) status.textContent = t("voiceUnsupported");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
      let mimeType = "";
      for (let i = 0; i < preferredTypes.length; i += 1) {
        if (MediaRecorder.isTypeSupported(preferredTypes[i])) {
          mimeType = preferredTypes[i];
          break;
        }
      }

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType: mimeType }) : new MediaRecorder(stream);
      state.mediaRecorder = recorder;
      state.audioChunks = [];
      state.recordStartTs = Date.now();

      recorder.ondataavailable = function (ev) {
        if (ev.data && ev.data.size > 0) {
          state.audioChunks.push(ev.data);
        }
      };

      recorder.onstop = function () {
        stopRecordingTimer();
        stream.getTracks().forEach(function (track) {
          track.stop();
        });
        const elapsed = Math.max(1, Math.round((Date.now() - state.recordStartTs) / 1000));
        const blobType = recorder.mimeType || "audio/webm";
        state.audioBlob = new Blob(state.audioChunks, { type: blobType });
        if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
        state.audioUrl = URL.createObjectURL(state.audioBlob);

        if (preview) {
          preview.src = state.audioUrl;
          preview.classList.remove("hidden");
        }
        if (clearBtn) clearBtn.classList.remove("hidden");
        if (timer) timer.classList.remove("recording");
        if (toggleBtn) toggleBtn.textContent = t("voiceStart");
        if (status) status.textContent = t("voiceRecorded", { duration: formatDuration(elapsed) });
        announce(t("voiceRecorded", { duration: formatDuration(elapsed) }));
      };

      recorder.start();
      if (toggleBtn) toggleBtn.textContent = t("voiceStop");
      if (timer) {
        timer.textContent = "00:00";
        timer.classList.add("recording");
      }
      if (status) status.textContent = t("voiceRecording");
      state.recordTimerId = window.setInterval(function () {
        const secs = Math.floor((Date.now() - state.recordStartTs) / 1000);
        if (timer) timer.textContent = formatDuration(secs);
      }, 500);
    } catch (_err) {
      if (status) status.textContent = t("voiceDenied");
    }
  }

  /* =========================
   * Step 1 -> POST /api/analyze
   * ========================= */
  function setAnalyzeLoading(isLoading) {
    const panel = $("analyze-loading");
    const textEl = $("analyze-loading-text");
    const btn = $("analyze-btn");

    state.loadingTimerIds.forEach(function (id) {
      window.clearTimeout(id);
    });
    state.loadingTimerIds = [];

    if (btn) btn.disabled = isLoading;
    if (!panel) return;

    if (isLoading) {
      panel.classList.remove("hidden");
      if (textEl) textEl.textContent = t("loadingStage1");
      state.loadingTimerIds.push(
        window.setTimeout(function () {
          if (textEl) textEl.textContent = t("loadingStage2");
        }, 1200)
      );
      state.loadingTimerIds.push(
        window.setTimeout(function () {
          if (textEl) textEl.textContent = t("loadingStage3");
        }, 2600)
      );
    } else {
      panel.classList.add("hidden");
    }
  }

  async function runAnalyze(explicitDemoId) {
    hideAlert();
    const notes = ($("notes-input") ? $("notes-input").value : "").trim();
    const demoId = explicitDemoId || state.selectedDemoId || "";

    if (!notes && !state.files.length && !state.audioBlob && !demoId) {
      showAlert(t("inputRequiredError"), "error");
      return;
    }

    const formData = new FormData();
    formData.append("text", notes);
    formData.append("language", getLang());
    if (demoId) {
      formData.append("demo_case_id", demoId);
    }
    state.files.forEach(function (entry) {
      formData.append("files", entry.file, entry.file.name);
    });
    if (state.audioBlob) {
      const ext = state.audioBlob.type.includes("mp4") ? "mp4" : (state.audioBlob.type.includes("ogg") ? "ogg" : "webm");
      formData.append("audio", state.audioBlob, "voice_note." + ext);
    }

    setAnalyzeLoading(true);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        body: formData
      });
      const payload = await res.json().catch(function () {
        return {};
      });
      if (!res.ok) {
        throw new Error(payload.detail || "Analysis failed (HTTP " + res.status + ")");
      }

      state.analysis = payload;
      state.extracted = JSON.parse(JSON.stringify(payload.extracted || {}));
      state.confirmed = null;

      if (payload.disclaimer && $("clinical-disclaimer")) {
        $("clinical-disclaimer").textContent = payload.disclaimer;
      }

      const checkbox = $("confirm-checkbox");
      const confirmBtn = $("confirm-unlock-btn");
      if (checkbox) checkbox.checked = false;
      if (confirmBtn) confirmBtn.disabled = true;

      renderStep2();
      goToStep(2);
      announce(t("step2Title"));
    } catch (err) {
      showAlert(err.message || "Unable to complete analysis.", "error");
    } finally {
      setAnalyzeLoading(false);
    }
  }

  /* =========================
   * Step 2: Render Verification Gate
   * ========================= */
  function renderStep2() {
    if (!state.analysis) return;
    renderVerificationMatrix();
    renderSafetyPreview();
    renderPatientInfo();
    renderEditableMedications();
    renderEditableAllergies();
    renderReadOnlyFacts();
  }

  function renderVerificationMatrix() {
    const container = $("verification-matrix");
    const modeBadge = $("pipeline-mode-badge");
    const auditorBox = $("auditor-summary-box");
    if (!container) return;
    clearEl(container);

    const v = state.analysis.verification || {};
    const l1 = Boolean(v.layer1_schema_valid);
    const l2 = v.layer2_quote_grounding || { passed: false, grounded_count: 0, total_facts: 0, ungrounded_items: [] };
    const l3 = v.layer3_gemini_auditor || { passed: false, trust_score: 0, summary: "", discrepancies: [], missing_critical_info: [] };
    const l4 = v.layer4_safety_engine || { total_alerts: 0, critical_count: 0, high_count: 0, triage_level: "GREEN_STANDARD" };
    const l5 = Boolean(state.confirmed || v.layer5_user_confirmed);

    if (modeBadge) {
      const isLive = state.analysis.mode === "gemini_live";
      modeBadge.className = "badge " + (isLive ? "badge-verified" : "badge-info");
      modeBadge.textContent = isLive ? t("modeLive") : t("modeDemo");
    }

    const layers = [
      {
        name: t("layer1Name"),
        stateClass: l1 ? "pass" : "critical",
        badgeClass: l1 ? "badge-verified" : "badge-critical",
        badgeText: l1 ? t("statusPass") : t("statusWarn"),
        detail: "Pydantic v2"
      },
      {
        name: t("layer2Name"),
        stateClass: l2.passed ? "pass" : "warn",
        badgeClass: l2.passed ? "badge-verified" : "badge-high",
        badgeText: l2.passed ? t("statusPass") : t("statusWarn"),
        detail: t("factsGrounded", { grounded: l2.grounded_count || 0, total: l2.total_facts || 0 })
      },
      {
        name: t("layer3Name"),
        stateClass: l3.passed && (l3.trust_score || 0) >= 75 ? "pass" : "warn",
        badgeClass: l3.passed && (l3.trust_score || 0) >= 75 ? "badge-verified" : "badge-high",
        badgeText: t("trustScoreLabel", { score: l3.trust_score || 0 }),
        detail: l3.passed ? t("statusPass") : t("statusWarn")
      },
      {
        name: t("layer4Name"),
        stateClass: l4.critical_count > 0 ? "critical" : (l4.high_count > 0 ? "warn" : "pass"),
        badgeClass: l4.critical_count > 0 ? "badge-critical" : (l4.high_count > 0 ? "badge-high" : "badge-verified"),
        badgeText: l4.critical_count > 0 ? t("statusCritical") : (l4.total_alerts > 0 ? t("statusWarn") : t("statusPass")),
        detail: (l4.total_alerts || 0) + " alert(s) · " + (l4.triage_level || "GREEN_STANDARD")
      },
      {
        name: t("layer5Name"),
        stateClass: l5 ? "pass" : "warn",
        badgeClass: l5 ? "badge-verified" : "badge-high",
        badgeText: l5 ? t("statusConfirmed") : t("statusLocked"),
        detail: l5 ? t("statusPass") : t("gateBannerTitle")
      }
    ];

    layers.forEach(function (item) {
      const card = el("div", "matrix-item " + item.stateClass);
      card.appendChild(el("div", "matrix-layer-name", item.name));
      card.appendChild(el("span", "badge " + item.badgeClass, item.badgeText));
      card.appendChild(el("div", "matrix-detail", item.detail));
      container.appendChild(card);
    });

    if (auditorBox) {
      clearEl(auditorBox);
      if (l3.summary || (l3.discrepancies && l3.discrepancies.length) || (l3.missing_critical_info && l3.missing_critical_info.length)) {
        auditorBox.classList.remove("hidden");
        if (l3.summary) {
          const p = el("p", "", l3.summary);
          p.style.margin = "0";
          p.style.fontWeight = "600";
          auditorBox.appendChild(p);
        }
        const lists = el("div", "auditor-lists");
        if (Array.isArray(l3.discrepancies) && l3.discrepancies.length) {
          const col = el("div");
          col.appendChild(el("strong", "", t("auditorDiscrepancies")));
          const ul = el("ul");
          l3.discrepancies.forEach(function (d) {
            ul.appendChild(el("li", "", d));
          });
          col.appendChild(ul);
          lists.appendChild(col);
        }
        if (Array.isArray(l3.missing_critical_info) && l3.missing_critical_info.length) {
          const col = el("div");
          col.appendChild(el("strong", "", t("auditorMissing")));
          const ul = el("ul");
          l3.missing_critical_info.forEach(function (m) {
            ul.appendChild(el("li", "", m));
          });
          col.appendChild(ul);
          lists.appendChild(col);
        }
        if (lists.childNodes.length) {
          auditorBox.appendChild(lists);
        }
      } else {
        auditorBox.classList.add("hidden");
      }
    }
  }

  function createSafetyAlertCard(alert) {
    const isCritical = String(alert.severity || "").toUpperCase() === "CRITICAL";
    const card = el("div", "safety-alert-card" + (isCritical ? " critical" : ""));

    const head = el("div", "safety-alert-head");
    head.appendChild(el("span", "safety-alert-title", alert.title || alert.category || "Clinical Alert"));
    head.appendChild(el("span", "badge " + severityBadgeClass(alert.severity), alert.severity || "HIGH"));
    card.appendChild(head);

    if (alert.message) {
      card.appendChild(el("p", "safety-alert-body", alert.message));
    }
    if (alert.action) {
      const act = el("p", "safety-alert-body", t("immediateActionLabel") + ": " + alert.action);
      act.style.marginTop = "6px";
      act.style.fontWeight = "600";
      card.appendChild(act);
    }
    return card;
  }

  function renderSafetyPreview() {
    const container = $("safety-preview-list");
    const countBadge = $("safety-count-badge");
    if (!container) return;
    clearEl(container);

    const l4 = (state.analysis.verification && state.analysis.verification.layer4_safety_engine) || {};
    const allAlerts = []
      .concat(l4.red_flags || [])
      .concat(l4.allergy_conflicts || [])
      .concat(l4.drug_interactions || []);

    if (countBadge) {
      countBadge.className = "badge " + (l4.critical_count > 0 ? "badge-critical" : (allAlerts.length ? "badge-high" : "badge-verified"));
      countBadge.textContent = allAlerts.length + " · " + (l4.triage_level || "GREEN_STANDARD");
    }

    if (!allAlerts.length) {
      container.appendChild(el("p", "card-hint", t("noSafetyIssues")));
      return;
    }

    allAlerts.forEach(function (a) {
      container.appendChild(createSafetyAlertCard(a));
    });
  }

  function renderPatientInfo() {
    const grid = $("patient-info-grid");
    const ccBox = $("chief-complaint-box");
    const ex = state.extracted || {};

    if (grid) {
      clearEl(grid);
      const fields = [
        { label: t("fieldPatientName"), val: ex.patient_name || t("notProvided") },
        { label: t("fieldAgeSex"), val: ex.age_sex || t("notProvided") },
        { label: t("fieldBloodGroup"), val: ex.blood_group || t("notProvided") },
        { label: t("fieldEmergencyContact"), val: ex.emergency_contact || t("notProvided") }
      ];
      fields.forEach(function (f) {
        const box = el("div", "patient-field");
        box.appendChild(el("div", "patient-field-label", f.label));
        box.appendChild(el("div", "patient-field-val", f.val));
        grid.appendChild(box);
      });
    }

    if (ccBox) {
      clearEl(ccBox);
      ccBox.appendChild(el("div", "patient-field-label", t("fieldChiefComplaint")));
      const ccVal = el("div", "patient-field-val", ex.chief_complaint || t("notProvided"));
      ccVal.style.marginBottom = "6px";
      ccBox.appendChild(ccVal);
      if (ex.chief_complaint) {
        ccBox.appendChild(createQuotePill(ex.chief_complaint_quote));
      }
    }
  }

  function renderEditableMedications() {
    const list = $("medications-list");
    if (!list) return;
    clearEl(list);

    const meds = (state.extracted && Array.isArray(state.extracted.medications)) ? state.extracted.medications : [];
    if (!meds.length) {
      list.appendChild(el("p", "card-hint", t("noneExtracted")));
      return;
    }

    meds.forEach(function (med, idx) {
      const row = el("div", "fact-row");
      const inputs = el("div", "fact-inputs");

      const nameIn = document.createElement("input");
      nameIn.type = "text";
      nameIn.className = "inline-input";
      nameIn.value = med.name || "";
      nameIn.placeholder = t("medNamePlaceholder");
      nameIn.setAttribute("aria-label", t("medNamePlaceholder"));
      nameIn.addEventListener("input", function () {
        med.name = nameIn.value;
      });

      const doseIn = document.createElement("input");
      doseIn.type = "text";
      doseIn.className = "inline-input";
      doseIn.value = med.dose || "";
      doseIn.placeholder = t("medDosePlaceholder");
      doseIn.setAttribute("aria-label", t("medDosePlaceholder"));
      doseIn.addEventListener("input", function () {
        med.dose = doseIn.value;
      });

      const freqIn = document.createElement("input");
      freqIn.type = "text";
      freqIn.className = "inline-input";
      freqIn.value = med.frequency || "";
      freqIn.placeholder = t("medFreqPlaceholder");
      freqIn.setAttribute("aria-label", t("medFreqPlaceholder"));
      freqIn.addEventListener("input", function () {
        med.frequency = freqIn.value;
      });

      const rmBtn = el("button", "btn btn-secondary btn-sm", t("removeItem"));
      rmBtn.type = "button";
      rmBtn.addEventListener("click", function () {
        state.extracted.medications.splice(idx, 1);
        renderEditableMedications();
      });

      inputs.appendChild(nameIn);
      inputs.appendChild(doseIn);
      inputs.appendChild(freqIn);
      inputs.appendChild(rmBtn);
      row.appendChild(inputs);
      row.appendChild(createQuotePill(med.source_quote));
      list.appendChild(row);
    });
  }

  function renderEditableAllergies() {
    const list = $("allergies-list");
    if (!list) return;
    clearEl(list);

    const allergies = (state.extracted && Array.isArray(state.extracted.allergies)) ? state.extracted.allergies : [];
    if (!allergies.length) {
      list.appendChild(el("p", "card-hint", t("noneExtracted")));
      return;
    }

    allergies.forEach(function (al, idx) {
      const row = el("div", "fact-row");
      const inputs = el("div", "fact-inputs two-col");

      const subIn = document.createElement("input");
      subIn.type = "text";
      subIn.className = "inline-input";
      subIn.value = al.substance || "";
      subIn.placeholder = t("allergyNamePlaceholder");
      subIn.setAttribute("aria-label", t("allergyNamePlaceholder"));
      subIn.addEventListener("input", function () {
        al.substance = subIn.value;
      });

      const reactIn = document.createElement("input");
      reactIn.type = "text";
      reactIn.className = "inline-input";
      reactIn.value = al.reaction || "";
      reactIn.placeholder = t("allergyReactionPlaceholder");
      reactIn.setAttribute("aria-label", t("allergyReactionPlaceholder"));
      reactIn.addEventListener("input", function () {
        al.reaction = reactIn.value;
      });

      const rmBtn = el("button", "btn btn-secondary btn-sm", t("removeItem"));
      rmBtn.type = "button";
      rmBtn.addEventListener("click", function () {
        state.extracted.allergies.splice(idx, 1);
        renderEditableAllergies();
      });

      inputs.appendChild(subIn);
      inputs.appendChild(reactIn);
      inputs.appendChild(rmBtn);
      row.appendChild(inputs);
      row.appendChild(createQuotePill(al.source_quote));
      list.appendChild(row);
    });
  }

  function renderReadOnlyFacts() {
    const ex = state.extracted || {};

    const vitalsList = $("vitals-list");
    if (vitalsList) {
      clearEl(vitalsList);
      const vitals = Array.isArray(ex.vitals_and_labs) ? ex.vitals_and_labs : [];
      if (!vitals.length) {
        vitalsList.appendChild(el("p", "card-hint", t("noneExtracted")));
      } else {
        vitals.forEach(function (v) {
          const row = el("div", "fact-row");
          const head = el("div", "safety-alert-head");
          const label = (v.name || "") + ": " + (v.value || "") + (v.unit ? " " + v.unit : "");
          head.appendChild(el("strong", "", label));
          if (v.flag) {
            head.appendChild(el("span", "badge " + severityBadgeClass(v.flag), v.flag));
          }
          row.appendChild(head);
          row.appendChild(createQuotePill(v.source_quote));
          vitalsList.appendChild(row);
        });
      }
    }

    const sympList = $("symptoms-list");
    if (sympList) {
      clearEl(sympList);
      const symptoms = Array.isArray(ex.symptoms) ? ex.symptoms : [];
      if (!symptoms.length) {
        sympList.appendChild(el("p", "card-hint", t("noneExtracted")));
      } else {
        symptoms.forEach(function (s) {
          const row = el("div", "fact-row");
          const head = el("div", "safety-alert-head");
          const txt = s.description + (s.onset ? " (" + s.onset + ")" : "");
          head.appendChild(el("strong", "", txt));
          if (s.severity) {
            head.appendChild(el("span", "badge " + severityBadgeClass(s.severity), s.severity));
          }
          row.appendChild(head);
          row.appendChild(createQuotePill(s.source_quote));
          sympList.appendChild(row);
        });
      }
    }

    const condList = $("conditions-list");
    if (condList) {
      clearEl(condList);
      const conditions = Array.isArray(ex.conditions) ? ex.conditions : [];
      if (!conditions.length) {
        condList.appendChild(el("p", "card-hint", t("noneExtracted")));
      } else {
        conditions.forEach(function (c) {
          const row = el("div", "fact-row");
          const head = el("div", "safety-alert-head");
          head.appendChild(el("strong", "", c.name || ""));
          if (c.status) {
            head.appendChild(el("span", "badge badge-neutral", c.status));
          }
          row.appendChild(head);
          row.appendChild(createQuotePill(c.source_quote));
          condList.appendChild(row);
        });
      }
    }
  }

  /* =========================
   * Step 2 -> POST /api/confirm
   * ========================= */
  async function runConfirm() {
    hideAlert();
    if (!state.analysis || !state.extracted) return;

    const checkbox = $("confirm-checkbox");
    if (!checkbox || !checkbox.checked) return;

    const btn = $("confirm-unlock-btn");
    if (btn) {
      btn.disabled = true;
      btn.textContent = t("confirmingBtn");
    }

    // Filter out empty user-added rows before sending to strict Pydantic schema
    const cleanExtracted = JSON.parse(JSON.stringify(state.extracted));
    cleanExtracted.medications = (cleanExtracted.medications || []).filter(function (m) {
      return m && String(m.name || "").trim().length > 0;
    });
    cleanExtracted.allergies = (cleanExtracted.allergies || []).filter(function (a) {
      return a && String(a.substance || "").trim().length > 0;
    });

    try {
      const res = await fetch("/api/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          analysis_id: state.analysis.analysis_id,
          confirmation_token: state.analysis.confirmation_token,
          user_confirmed: true,
          language: getLang(),
          extracted: cleanExtracted
        })
      });

      const payload = await res.json().catch(function () {
        return {};
      });
      if (!res.ok) {
        throw new Error(payload.detail || "Confirmation failed (HTTP " + res.status + ")");
      }

      state.confirmed = payload;
      renderStep3();
      goToStep(3);
      announce(t("verifiedBannerTitle"));
    } catch (err) {
      showAlert(err.message || "Could not unlock verified outputs.", "error");
    } finally {
      if (btn) {
        btn.disabled = !(checkbox && checkbox.checked);
        btn.textContent = t("confirmBtn");
      }
    }
  }

  /* =========================
   * Step 3: Render Verified Outputs
   * ========================= */
  function setActiveOutputTab(panelId) {
    state.activeOutputTab = panelId;
    document.querySelectorAll(".output-tab").forEach(function (tab) {
      const isSelected = tab.getAttribute("data-panel") === panelId;
      tab.classList.toggle("active", isSelected);
      tab.setAttribute("aria-selected", isSelected ? "true" : "false");
    });
    document.querySelectorAll(".output-panel").forEach(function (panel) {
      panel.classList.toggle("hidden", panel.id !== panelId);
    });
  }

  function renderStep3() {
    if (!state.confirmed) return;
    const data = state.confirmed;

    const tsEl = $("confirmed-timestamp");
    if (tsEl) tsEl.textContent = data.confirmed_at_utc || "";
    const noticeEl = $("stateless-notice-text");
    if (noticeEl) {
      const localizedNotice = t("statelessNotice");
      noticeEl.textContent = "· " + (localizedNotice || data.stateless_notice || "");
    }

    renderRedFlagsOutput();
    renderSbarOutput();
    renderChecklistOutput();
    renderQrCardOutput();
    setActiveOutputTab(state.activeOutputTab);
  }

  function renderRedFlagsOutput() {
    const container = $("red-flags-output");
    const triageBadge = $("triage-level-badge");
    if (!container) return;
    clearEl(container);

    const summary = state.confirmed.er_handoff_summary || {};
    const triage = summary.triage_level || (state.confirmed.safety_recheck && state.confirmed.safety_recheck.triage_level) || "GREEN_STANDARD";

    if (triageBadge) {
      triageBadge.className = "badge " + severityBadgeClass(triage);
      triageBadge.textContent = t("triageLevelLabel") + ": " + triage;
    }

    const alerts = Array.isArray(state.confirmed.red_flag_alerts) ? state.confirmed.red_flag_alerts : [];
    const recheck = state.confirmed.safety_recheck || {};
    const combined = alerts.length
      ? alerts
      : [].concat(recheck.red_flags || [], recheck.allergy_conflicts || [], recheck.drug_interactions || []);

    if (!combined.length) {
      container.appendChild(el("p", "card-hint", t("noRedFlagsAction")));
      return;
    }

    combined.forEach(function (a) {
      container.appendChild(createSafetyAlertCard(a));
    });
  }

  function renderSbarOutput() {
    const grid = $("sbar-grid");
    if (!grid) return;
    clearEl(grid);

    const sbar = state.confirmed.er_handoff_summary || {};
    const sections = [
      { title: t("sbarSituation"), body: sbar.situation || "" },
      { title: t("sbarBackground"), body: sbar.background || "" },
      { title: t("sbarAssessment"), body: sbar.assessment || "" },
      { title: t("sbarRecommendation"), body: sbar.recommendation || "" }
    ];

    sections.forEach(function (s) {
      const box = el("div", "sbar-box");
      box.appendChild(el("h4", "", s.title));
      box.appendChild(el("p", "", s.body));
      grid.appendChild(box);
    });
  }

  function renderChecklistOutput() {
    const container = $("checklist-output");
    const progressEl = $("checklist-progress");
    if (!container) return;
    clearEl(container);

    const items = Array.isArray(state.confirmed.medication_allergy_checklist)
      ? state.confirmed.medication_allergy_checklist
      : [];

    function updateProgress() {
      const done = items.filter(function (i) {
        return Boolean(i.checked);
      }).length;
      if (progressEl) {
        progressEl.textContent = t("checklistProgress", { done: done, total: items.length });
      }
    }

    if (!items.length) {
      container.appendChild(el("p", "card-hint", t("noneExtracted")));
      updateProgress();
      return;
    }

    items.forEach(function (item) {
      const label = el("label", "checklist-item" + (item.checked ? " checked" : ""));
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = Boolean(item.checked);
      cb.addEventListener("change", function () {
        item.checked = cb.checked;
        label.classList.toggle("checked", cb.checked);
        updateProgress();
      });

      const body = el("div");
      body.style.flex = "1";

      const top = el("div", "safety-alert-head");
      const titleSpan = el("span", "checklist-text", item.item || "");
      titleSpan.style.fontWeight = "700";
      top.appendChild(titleSpan);
      top.appendChild(el("span", "badge " + severityBadgeClass(item.priority), item.priority || "INFO"));
      body.appendChild(top);

      if (item.detail) {
        const det = el("p", "safety-alert-body", item.detail);
        det.style.marginBottom = "6px";
        body.appendChild(det);
      }
      if (item.source_quote) {
        body.appendChild(createQuotePill(item.source_quote));
      }

      label.appendChild(cb);
      label.appendChild(body);
      container.appendChild(label);
    });

    updateProgress();
  }

  function renderQrCardOutput() {
    const qr = state.confirmed.qr_health_card || {};
    const fields = qr.card_fields || {};

    const img = $("qr-card-img");
    if (img && qr.qr_svg_data_uri) {
      img.src = qr.qr_svg_data_uri;
    }

    const bloodEl = $("qr-card-blood");
    if (bloodEl) {
      bloodEl.textContent = t("qrBloodGroup") + ": " + (fields.blood_group || (state.extracted && state.extracted.blood_group) || "Unknown");
    }

    const container = $("qr-card-fields");
    if (!container) return;
    clearEl(container);

    const rows = [
      { label: t("fieldPatientName"), val: [fields.patient_name, fields.age_sex].filter(Boolean).join(" · ") || t("notProvided") },
      { label: t("qrAllergies"), val: formatFieldVal(fields.allergies) },
      { label: t("qrMedications"), val: formatFieldVal(fields.medications) },
      { label: t("qrCriticalAlerts"), val: formatFieldVal(fields.critical_alerts) },
      { label: t("qrEmergencyContact"), val: fields.emergency_contact || t("notProvided") },
      { label: t("verifiedAtLabel"), val: fields.verified_at_utc || state.confirmed.confirmed_at_utc || "" }
    ];

    rows.forEach(function (r) {
      const row = el("div", "qr-field-row");
      row.appendChild(el("span", "qr-field-label", r.label));
      row.appendChild(el("span", "qr-field-value", r.val));
      container.appendChild(row);
    });
  }

  function formatFieldVal(val) {
    if (Array.isArray(val)) {
      return val.length ? val.join(", ") : t("noneExtracted");
    }
    if (val && String(val).trim()) return String(val);
    return t("noneExtracted");
  }

  async function copySbarSummary() {
    const sbar = state.confirmed && state.confirmed.er_handoff_summary;
    if (!sbar) return;
    const text = sbar.plain_text || [sbar.situation, sbar.background, sbar.assessment, sbar.recommendation].join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      showAlert(t("copiedFeedback"), "success");
      announce(t("copiedFeedback"));
    } catch (_err) {
      showAlert(t("copiedFeedback"), "info");
    }
  }

  function downloadQrSvg() {
    const uri = state.confirmed && state.confirmed.qr_health_card && state.confirmed.qr_health_card.qr_svg_data_uri;
    if (!uri) return;
    const a = document.createElement("a");
    a.href = uri;
    a.download = "medbridge-emergency-qr-card.svg";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  /* =========================
   * Wipe Memory & Reset
   * ========================= */
  function wipeSessionMemory() {
    clearAllFiles();
    clearVoiceNote();
    const notesEl = $("notes-input");
    if (notesEl) notesEl.value = "";
    const cb = $("confirm-checkbox");
    if (cb) cb.checked = false;
    const confirmBtn = $("confirm-unlock-btn");
    if (confirmBtn) confirmBtn.disabled = true;

    state.selectedDemoId = null;
    state.analysis = null;
    state.extracted = null;
    state.confirmed = null;
    state.activeOutputTab = "panel-alerts";

    goToStep(1);
    showAlert(t("memoryWipedToast"), "success");
    announce(t("memoryWipedToast"));
  }

  function refreshTranslatedDynamicUI() {
    if (state.health) {
      const text = $("health-pill-text");
      if (text) {
        text.textContent = state.health.gemini_configured ? t("healthGeminiLive") : t("healthDemoReady");
      }
    }
    renderDemoCases();
    updateProgressRail();
    if (state.analysis) renderStep2();
    if (state.confirmed) renderStep3();
  }

  /* =========================
   * Wire Event Listeners
   * ========================= */
  function init() {
    if (window.MedBridgeI18n) {
      window.MedBridgeI18n.applyTranslations("en");
    }

    // Language switcher
    document.querySelectorAll(".lang-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const lang = btn.getAttribute("data-lang");
        if (lang && window.MedBridgeI18n) {
          window.MedBridgeI18n.setLang(lang);
          refreshTranslatedDynamicUI();
        }
      });
    });

    // Cognify Light/Dark Theme Toggle (in-memory only, zero storage)
    const themeToggleBtn = $("theme-toggle-btn");
    if (themeToggleBtn) {
      themeToggleBtn.addEventListener("click", function () {
        const isDark = document.documentElement.classList.toggle("dark");
        themeToggleBtn.setAttribute("aria-pressed", isDark ? "true" : "false");
        const moonIcon = $("icon-moon");
        const sunIcon = $("icon-sun");
        if (moonIcon) moonIcon.classList.toggle("hidden", isDark);
        if (sunIcon) sunIcon.classList.toggle("hidden", !isDark);
      });
    }

    // Alert banner close
    const alertClose = $("alert-banner-close");
    if (alertClose) alertClose.addEventListener("click", hideAlert);

    // Step rail navigation
    const r1 = $("rail-step-1");
    const r2 = $("rail-step-2");
    const r3 = $("rail-step-3");
    if (r1) r1.addEventListener("click", function () { goToStep(1); });
    if (r2) r2.addEventListener("click", function () { if (state.analysis) goToStep(2); });
    if (r3) r3.addEventListener("click", function () { if (state.confirmed) goToStep(3); });

    // File upload
    const dropzone = $("file-dropzone");
    const fileInput = $("file-input");
    const browseBtn = $("file-browse-btn");
    if (browseBtn && fileInput) {
      browseBtn.addEventListener("click", function () { fileInput.click(); });
      fileInput.addEventListener("change", function () {
        addFiles(fileInput.files);
        fileInput.value = "";
      });
    }
    if (dropzone) {
      dropzone.addEventListener("dragover", function (ev) {
        ev.preventDefault();
        dropzone.classList.add("drag-over");
      });
      dropzone.addEventListener("dragleave", function () {
        dropzone.classList.remove("drag-over");
      });
      dropzone.addEventListener("drop", function (ev) {
        ev.preventDefault();
        dropzone.classList.remove("drag-over");
        if (ev.dataTransfer && ev.dataTransfer.files) {
          addFiles(ev.dataTransfer.files);
        }
      });
    }

    // Voice recorder
    const voiceToggle = $("voice-toggle-btn");
    const voiceClear = $("voice-clear-btn");
    if (voiceToggle) voiceToggle.addEventListener("click", toggleVoiceRecording);
    if (voiceClear) voiceClear.addEventListener("click", clearVoiceNote);

    // Notes input clears explicit demo tag when manually edited
    const notesEl = $("notes-input");
    if (notesEl) {
      notesEl.addEventListener("input", function () {
        state.selectedDemoId = null;
      });
    }

    // Step 1 buttons
    const analyzeBtn = $("analyze-btn");
    const clearIntakeBtn = $("clear-intake-btn");
    if (analyzeBtn) analyzeBtn.addEventListener("click", function () { runAnalyze(null); });
    if (clearIntakeBtn) {
      clearIntakeBtn.addEventListener("click", function () {
        clearAllFiles();
        clearVoiceNote();
        if (notesEl) notesEl.value = "";
        state.selectedDemoId = null;
        hideAlert();
      });
    }

    // Step 2 buttons
    const addMedBtn = $("add-med-btn");
    if (addMedBtn) {
      addMedBtn.addEventListener("click", function () {
        if (!state.extracted) return;
        state.extracted.medications = state.extracted.medications || [];
        state.extracted.medications.push({
          name: "",
          generic_name: "",
          dose: "",
          frequency: "",
          source_quote: "User-added during verification review"
        });
        renderEditableMedications();
      });
    }

    const addAllergyBtn = $("add-allergy-btn");
    if (addAllergyBtn) {
      addAllergyBtn.addEventListener("click", function () {
        if (!state.extracted) return;
        state.extracted.allergies = state.extracted.allergies || [];
        state.extracted.allergies.push({
          substance: "",
          reaction: "",
          severity: "HIGH",
          source_quote: "User-added during verification review"
        });
        renderEditableAllergies();
      });
    }

    const confirmCheckbox = $("confirm-checkbox");
    const confirmUnlockBtn = $("confirm-unlock-btn");
    if (confirmCheckbox && confirmUnlockBtn) {
      confirmCheckbox.addEventListener("change", function () {
        confirmUnlockBtn.disabled = !confirmCheckbox.checked;
      });
      confirmUnlockBtn.addEventListener("click", runConfirm);
    }

    const backBtn = $("back-to-step1-btn");
    if (backBtn) backBtn.addEventListener("click", function () { goToStep(1); });

    // Step 3 output tabs & actions
    document.querySelectorAll(".output-tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        const panelId = tab.getAttribute("data-panel");
        if (panelId) setActiveOutputTab(panelId);
      });
    });

    const copySbarBtn = $("copy-sbar-btn");
    if (copySbarBtn) copySbarBtn.addEventListener("click", copySbarSummary);

    ["print-all-btn", "print-sbar-btn", "print-qr-btn"].forEach(function (id) {
      const btn = $(id);
      if (btn) btn.addEventListener("click", function () { window.print(); });
    });

    const downloadQrBtn = $("download-qr-btn");
    if (downloadQrBtn) downloadQrBtn.addEventListener("click", downloadQrSvg);

    const wipeBtn = $("wipe-memory-btn");
    if (wipeBtn) wipeBtn.addEventListener("click", wipeSessionMemory);

    // Boot
    checkHealth();
    loadDemoCases();
    updateProgressRail();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
