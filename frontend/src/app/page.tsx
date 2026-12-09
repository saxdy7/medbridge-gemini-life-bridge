"use client";

import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { Step1Intake, type AttachedFile } from "@/components/Step1Intake";
import { Step2Verify } from "@/components/Step2Verify";
import { RecentCases } from "@/components/RecentCases";
import { SaveCaseCard } from "@/components/SaveCaseCard";
import { Step3Outputs } from "@/components/Step3Outputs";
import { TopNav } from "@/components/TopNav";
import {
  caseShareUrl,
  deleteCase,
  forgetCase,
  isValidCaseId,
  loadCase,
  readRecentCases,
  rememberCase,
  saveCase,
  type RecentCase,
} from "@/lib/cases";
import { getApiBase, translate } from "@/lib/i18n";
import type {
  AnalyzeResponse,
  ChecklistItem,
  ConfirmResponse,
  DemoCaseItem,
  ExtractedMedicalData,
  HealthResponse,
  SavedCaseResponse,
  SupportedLanguage,
} from "@/lib/types";

const MAX_FILES = 3;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

export default function MedBridgePage() {
  const [lang, setLang] = useState<SupportedLanguage>("en");
  const [isDark, setIsDark] = useState(false);
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [demoCases, setDemoCases] = useState<DemoCaseItem[]>([]);
  const [demoLoading, setDemoLoading] = useState(true);

  const [notes, setNotes] = useState("");
  const [selectedDemoId, setSelectedDemoId] = useState<string | null>(null);
  const [files, setFiles] = useState<AttachedFile[]>([]);

  // Voice recording state
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [voiceMessageKey, setVoiceMessageKey] = useState<
    "voiceReady" | "voiceRecording" | "voiceRecorded" | "voiceDenied" | "voiceUnsupported"
  >("voiceReady");
  const [recordedDuration, setRecordedDuration] = useState("00:00");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  // Pipeline state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [loadingStage, setLoadingStage] = useState<1 | 2 | 3>(1);
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [extracted, setExtracted] = useState<ExtractedMedicalData | null>(null);
  const [userChecked, setUserChecked] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [confirmed, setConfirmed] = useState<ConfirmResponse | null>(null);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [disclaimer, setDisclaimer] = useState<string | null>(null);

  // Opt-in saved handoff (server link) + links remembered on this device
  const [savedCase, setSavedCase] = useState<SavedCaseResponse | null>(null);
  const [isSavingCase, setIsSavingCase] = useState(false);
  const [openedFromLink, setOpenedFromLink] = useState(false);
  const [recentCases, setRecentCases] = useState<RecentCase[]>([]);
  const lastConfirmBodyRef = useRef<unknown>(null);

  // Banners & ARIA live region
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const [banner, setBanner] = useState<{ text: string; tone: "error" | "success" | "info" } | null>(
    null,
  );
  const [liveStatus, setLiveStatus] = useState("");

  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
    translate(lang, key, params);

  useEffect(() => {
    if (banner && bannerRef.current) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      bannerRef.current.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    }
  }, [banner]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  // Initial /health and /api/demo-cases fetch
  useEffect(() => {
    const base = getApiBase();
    fetch(`${base}/health`, { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<HealthResponse>;
      })
      .then((data) => {
        setHealth(data);
        setHealthError(false);
      })
      .catch(() => setHealthError(true));

    fetch(`${base}/api/demo-cases`, { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ cases: DemoCaseItem[] }>;
      })
      .then((data) => setDemoCases(Array.isArray(data.cases) ? data.cases : []))
      .catch(() => setDemoCases([]))
      .finally(() => setDemoLoading(false));
  }, []);

  // Recent saved links on this device, and open a shared link (/?case=<id>)
  useEffect(() => {
    setRecentCases(readRecentCases());
    const caseId = new URLSearchParams(window.location.search).get("case");
    if (isValidCaseId(caseId)) void openSavedCase(caseId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const handleAddFiles = (incomingList: FileList | File[]) => {
    setBanner(null);
    const incoming = Array.from(incomingList);
    setFiles((prev) => {
      const next = [...prev];
      for (const f of incoming) {
        if (next.length >= MAX_FILES) {
          setBanner({ text: t("uploadMaxError"), tone: "error" });
          break;
        }
        if (!ALLOWED_TYPES.has(f.type)) {
          setBanner({ text: t("uploadTypeError", { name: f.name }), tone: "error" });
          continue;
        }
        if (f.size > MAX_FILE_BYTES) {
          setBanner({ text: t("uploadSizeError", { name: f.name }), tone: "error" });
          continue;
        }
        const objectUrl = f.type.startsWith("image/") ? URL.createObjectURL(f) : null;
        next.push({ file: f, objectUrl });
      }
      return next;
    });
  };

  const handleRemoveFile = (index: number) => {
    setFiles((prev) => {
      const target = prev[index];
      if (target?.objectUrl) URL.revokeObjectURL(target.objectUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const clearAudio = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioBlob(null);
    setAudioUrl(null);
    setIsRecording(false);
    setRecordSeconds(0);
    setVoiceMessageKey("voiceReady");
  };

  const toggleRecording = async () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
      return;
    }
    if (
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setVoiceMessageKey("voiceUnsupported");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferred = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
      const mimeType = preferred.find((m) => MediaRecorder.isTypeSupported(m)) || "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      recordStartRef.current = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        stream.getTracks().forEach((tr) => tr.stop());
        const elapsed = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
        const m = String(Math.floor(elapsed / 60)).padStart(2, "0");
        const s = String(elapsed % 60).padStart(2, "0");
        const dur = `${m}:${s}`;

        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const url = URL.createObjectURL(blob);
        setAudioBlob(blob);
        setAudioUrl((old) => {
          if (old) URL.revokeObjectURL(old);
          return url;
        });
        setRecordedDuration(dur);
        setIsRecording(false);
        setVoiceMessageKey("voiceRecorded");
        setLiveStatus(translate(lang, "voiceRecorded", { duration: dur }));
      };

      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      setVoiceMessageKey("voiceRecording");
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds(Math.floor((Date.now() - recordStartRef.current) / 1000));
      }, 500);
    } catch {
      setVoiceMessageKey("voiceDenied");
    }
  };

  const runAnalyze = async (
    explicitDemoId?: string,
    explicitText?: string,
    explicitLang?: SupportedLanguage,
  ) => {
    setBanner(null);
    const activeLang = explicitLang || lang;
    const textValue = (explicitText !== undefined ? explicitText : notes).trim();
    const demoId = explicitDemoId ?? selectedDemoId ?? "";

    if (!textValue && files.length === 0 && !audioBlob && !demoId) {
      setBanner({ text: translate(activeLang, "inputRequiredError"), tone: "error" });
      return;
    }

    const formData = new FormData();
    formData.append("text", textValue);
    formData.append("language", activeLang);
    if (demoId) formData.append("demo_case_id", demoId);
    files.forEach((entry) => formData.append("files", entry.file, entry.file.name));
    if (audioBlob) {
      const ext = audioBlob.type.includes("mp4")
        ? "mp4"
        : audioBlob.type.includes("ogg")
          ? "ogg"
          : "webm";
      formData.append("audio", audioBlob, `voice_note.${ext}`);
    }

    setIsAnalyzing(true);
    setLoadingStage(1);
    const t2 = window.setTimeout(() => setLoadingStage(2), 1100);
    const t3 = window.setTimeout(() => setLoadingStage(3), 2400);

    try {
      const res = await fetch(`${getApiBase()}/api/analyze`, {
        method: "POST",
        body: formData,
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.detail || `Analysis failed (HTTP ${res.status})`);
      }
      const data = payload as AnalyzeResponse;
      setAnalysis(data);
      setExtracted(JSON.parse(JSON.stringify(data.extracted)) as ExtractedMedicalData);
      setConfirmed(null);
      setUserChecked(false);
      if (data.disclaimer) setDisclaimer(data.disclaimer);
      setCurrentStep(2);
      setLiveStatus(translate(activeLang, "step2Title"));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : "Unable to complete analysis.",
        tone: "error",
      });
    } finally {
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      setIsAnalyzing(false);
    }
  };

  const handleConfirm = async () => {
    if (!analysis || !extracted || !userChecked) return;
    setBanner(null);
    setIsConfirming(true);

    const cleanExtracted: ExtractedMedicalData = {
      ...extracted,
      medications: extracted.medications.filter((m) => m.name.trim().length > 0),
      allergies: extracted.allergies.filter((a) => a.substance.trim().length > 0),
    };

    const confirmBody = {
      analysis_id: analysis.analysis_id,
      confirmation_token: analysis.confirmation_token,
      user_confirmed: true,
      language: lang,
      extracted: cleanExtracted,
    };

    try {
      const res = await fetch(`${getApiBase()}/api/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(confirmBody),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.detail || `Confirmation failed (HTTP ${res.status})`);
      }
      const data = payload as ConfirmResponse;
      lastConfirmBodyRef.current = confirmBody;
      setSavedCase(null);
      setOpenedFromLink(false);
      setConfirmed(data);
      setChecklist(data.medication_allergy_checklist || []);
      setCurrentStep(3);
      setLiveStatus(t("verifiedBannerTitle"));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : "Could not unlock verified outputs.",
        tone: "error",
      });
    } finally {
      setIsConfirming(false);
    }
  };

  const handleWipeMemory = () => {
    files.forEach((f) => f.objectUrl && URL.revokeObjectURL(f.objectUrl));
    setFiles([]);
    clearAudio();
    setNotes("");
    setSelectedDemoId(null);
    setAnalysis(null);
    setExtracted(null);
    setConfirmed(null);
    setChecklist([]);
    setUserChecked(false);
    setDisclaimer(null);
    setSavedCase(null);
    setOpenedFromLink(false);
    lastConfirmBodyRef.current = null;
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
    setCurrentStep(1);
    setBanner({ text: t("memoryWipedToast"), tone: "success" });
    setLiveStatus(t("memoryWipedToast"));
  };

  async function openSavedCase(caseId: string) {
    setBanner(null);
    try {
      const stored = await loadCase(caseId);
      const known = readRecentCases().find((c) => c.caseId === caseId);
      lastConfirmBodyRef.current = null;
      setOpenedFromLink(true);
      setSavedCase({
        case_id: stored.case_id,
        delete_token: known?.deleteToken ?? "",
        saved_at_utc: stored.saved_at_utc,
        expires_at_utc: stored.expires_at_utc,
        storage_backend: stored.storage_backend,
      });
      setLang(stored.result.language);
      setConfirmed(stored.result);
      setChecklist(stored.result.medication_allergy_checklist || []);
      setExtracted(null);
      setCurrentStep(3);
      window.history.replaceState(null, "", `/?case=${encodeURIComponent(caseId)}`);
    } catch {
      setRecentCases(forgetCase(caseId));
      setBanner({ text: t("caseLoadFailed"), tone: "error" });
    }
  }

  const handleSaveCase = async () => {
    if (!confirmed || !lastConfirmBodyRef.current) return;
    setIsSavingCase(true);
    setBanner(null);
    try {
      const receipt = await saveCase(lastConfirmBodyRef.current);
      setSavedCase(receipt);
      const sbar = confirmed.er_handoff_summary;
      setRecentCases(
        rememberCase({
          caseId: receipt.case_id,
          deleteToken: receipt.delete_token,
          savedAt: receipt.saved_at_utc,
          expiresAt: receipt.expires_at_utc,
          triage: sbar.triage_level,
          title: (sbar.situation || "MedBridge handoff").slice(0, 90),
        }),
      );
      setLiveStatus(t("caseSavedTitle"));
    } catch (err) {
      setBanner({ text: err instanceof Error ? err.message : "Could not save.", tone: "error" });
    } finally {
      setIsSavingCase(false);
    }
  };

  const handleDeleteCase = async () => {
    if (!savedCase?.delete_token) return;
    try {
      await deleteCase(savedCase.case_id, savedCase.delete_token);
      setRecentCases(forgetCase(savedCase.case_id));
      setSavedCase(null);
      setOpenedFromLink(false);
      if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
      setBanner({ text: t("caseDeletedToast"), tone: "success" });
      setLiveStatus(t("caseDeletedToast"));
    } catch (err) {
      setBanner({ text: err instanceof Error ? err.message : "Could not delete.", tone: "error" });
    }
  };

  const voiceStatusText =
    voiceMessageKey === "voiceRecorded"
      ? t("voiceRecorded", { duration: recordedDuration })
      : t(voiceMessageKey);

  const loadingStageText =
    loadingStage === 1
      ? t("loadingStage1")
      : loadingStage === 2
        ? t("loadingStage2")
        : t("loadingStage3");

  return (
    <div className="min-h-screen">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-neutral-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        {t("skipToMain")}
      </a>

      <TopNav
        lang={lang}
        onLangChange={setLang}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        health={health}
        healthError={healthError}
        currentStep={currentStep}
        hasAnalysis={Boolean(analysis)}
        hasConfirmed={Boolean(confirmed)}
        onStepChange={setCurrentStep}
      />

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl px-4 pb-14">
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {liveStatus}
        </div>

        {banner && (
          <div
            ref={bannerRef}
            role="alert"
            aria-live="assertive"
            className={`no-print mb-4 flex scroll-mt-32 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold ${
              banner.tone === "error"
                ? "border-red-300 bg-red-50/90 text-red-800 dark:border-red-500/40 dark:bg-red-500/20 dark:text-red-200"
                : banner.tone === "success"
                  ? "border-emerald-300 bg-emerald-50/90 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-200"
                  : "border-blue-300 bg-blue-50/90 text-blue-800 dark:border-blue-500/40 dark:bg-blue-500/20 dark:text-blue-200"
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              aria-label="Dismiss alert"
              onClick={() => setBanner(null)}
              className="rounded-full p-1 hover:bg-black/10 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {currentStep === 1 && (
          <Step1Intake
            lang={lang}
            demoCases={demoCases}
            demoLoading={demoLoading}
            notes={notes}
            onNotesChange={(val) => {
              setNotes(val);
              setSelectedDemoId(null);
            }}
            files={files}
            onAddFiles={handleAddFiles}
            onRemoveFile={handleRemoveFile}
            audioBlob={audioBlob}
            audioUrl={audioUrl}
            voiceStatusText={voiceStatusText}
            isRecording={isRecording}
            recordSeconds={recordSeconds}
            onToggleRecording={toggleRecording}
            onClearAudio={clearAudio}
            isAnalyzing={isAnalyzing}
            loadingStageText={loadingStageText}
            onRunDemo={(demo) => {
              setNotes(demo.input_text);
              setSelectedDemoId(demo.id);
              setLang(demo.language);
              void runAnalyze(demo.id, demo.input_text, demo.language);
            }}
            onAnalyze={() => void runAnalyze()}
            onClearAll={() => {
              files.forEach((f) => f.objectUrl && URL.revokeObjectURL(f.objectUrl));
              setFiles([]);
              clearAudio();
              setNotes("");
              setSelectedDemoId(null);
              setBanner(null);
            }}
          />
        )}

        {currentStep === 1 && (
          <div className="mt-5">
            <RecentCases
              lang={lang}
              cases={recentCases}
              onOpen={(id) => void openSavedCase(id)}
              onForget={(id) => setRecentCases(forgetCase(id))}
            />
          </div>
        )}

        {currentStep === 2 && analysis && extracted && (
          <Step2Verify
            lang={lang}
            analysis={analysis}
            extracted={extracted}
            isConfirmed={Boolean(confirmed)}
            userChecked={userChecked}
            isConfirming={isConfirming}
            onExtractedChange={setExtracted}
            onUserCheckedChange={setUserChecked}
            onConfirm={() => void handleConfirm()}
            onBack={() => setCurrentStep(1)}
          />
        )}

        {currentStep === 3 && confirmed && (
          <Step3Outputs
            lang={lang}
            confirmed={confirmed}
            extracted={extracted}
            checklist={checklist}
            onToggleChecklist={(id) =>
              setChecklist((prev) =>
                prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item)),
              )
            }
            onCopySummary={async () => {
              const sbar = confirmed.er_handoff_summary;
              const text =
                sbar.plain_text ||
                [sbar.situation, sbar.background, sbar.assessment, sbar.recommendation].join("\n\n");
              try {
                await navigator.clipboard.writeText(text);
              } catch {
                // fallback
              }
              setBanner({ text: t("copiedFeedback"), tone: "success" });
              setLiveStatus(t("copiedFeedback"));
            }}
            onWipeMemory={handleWipeMemory}
            isSaved={Boolean(savedCase)}
          />
        )}

        {currentStep === 3 && confirmed && (
          <div className="mt-5">
            <SaveCaseCard
              lang={lang}
              saved={savedCase}
              canSave={!openedFromLink && lastConfirmBodyRef.current !== null}
              isSaving={isSavingCase}
              shareUrl={savedCase ? caseShareUrl(savedCase.case_id) : null}
              onSave={() => void handleSaveCase()}
              onCopyLink={async () => {
                if (!savedCase) return;
                try {
                  await navigator.clipboard.writeText(caseShareUrl(savedCase.case_id));
                } catch {
                  // clipboard blocked: the link is shown on screen
                }
                setBanner({ text: t("copiedFeedback"), tone: "success" });
                setLiveStatus(t("copiedFeedback"));
              }}
              onDelete={() => void handleDeleteCase()}
            />
          </div>
        )}
      </main>

      <footer className="mx-auto max-w-6xl border-t border-black/10 px-4 py-5 text-xs text-neutral-600 dark:border-white/10 dark:text-neutral-400">
        <p>{disclaimer || t("disclaimerDefault")}</p>
        <p className="no-print mt-2">
          <a
            href="tel:112"
            className="font-semibold text-red-700 underline underline-offset-2 hover:text-red-800 dark:text-red-400"
          >
            {t("callEmergencyBtn")}
          </a>
        </p>
      </footer>
    </div>
  );
}
