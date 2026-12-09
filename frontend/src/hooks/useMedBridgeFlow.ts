"use client";

import { useCallback, useEffect, useState } from "react";
import type { Banner } from "@/components/StatusBanner";
import { useAttachments } from "@/hooks/useAttachments";
import { useBackendStatus } from "@/hooks/useBackendStatus";
import { clearCaseFromUrl, useSavedCase } from "@/hooks/useSavedCase";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";
import { analyzeIntake, confirmIntake, type ConfirmRequest } from "@/lib/api";
import { caseShareUrl, isValidCaseId } from "@/lib/cases";
import { translate, type TranslationKey } from "@/lib/i18n";
import { buildAnalyzeForm, isEmptyIntake, withoutBlankRows } from "@/lib/intake";
import { handoffPlainText } from "@/lib/outputs";
import type {
  AnalyzeResponse,
  ChecklistItem,
  ConfirmResponse,
  DemoCaseItem,
  ExtractedMedicalData,
  SupportedLanguage,
} from "@/lib/types";

export type Step = 1 | 2 | 3;
export type LoadingStage = 1 | 2 | 3;

const LOADING_STAGE_KEYS: Record<LoadingStage, TranslationKey> = {
  1: "loadingStage1",
  2: "loadingStage2",
  3: "loadingStage3",
};

const errorText = (err: unknown, fallback: string) =>
  err instanceof Error ? err.message : fallback;

const scrollToTop = () => {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
};

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Clipboard blocked (e.g. insecure context): the text stays visible on screen.
  }
}

/**
 * Orchestrates the 3-step MedBridge clinical workflow (intake -> 5-layer verify -> unlocked outputs),
 * composing attachments, voice recording, backend status, and optional saved-case persistence.
 */
export function useMedBridgeFlow() {
  const [lang, setLang] = useState<SupportedLanguage>("en");
  const [isDark, setIsDark] = useState(false);
  const [currentStep, setCurrentStep] = useState<Step>(1);

  const [notes, setNotes] = useState("");
  const [selectedDemoId, setSelectedDemoId] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [loadingStage, setLoadingStage] = useState<LoadingStage>(1);
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [extracted, setExtracted] = useState<ExtractedMedicalData | null>(null);
  const [userChecked, setUserChecked] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [confirmed, setConfirmed] = useState<ConfirmResponse | null>(null);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [disclaimer, setDisclaimer] = useState<string | null>(null);

  const [banner, setBanner] = useState<Banner | null>(null);
  const [liveStatus, setLiveStatus] = useState("");

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) => translate(lang, key, params),
    [lang],
  );

  /** Show a status banner and announce it to screen readers. */
  const notify = useCallback((text: string, tone: Banner["tone"]) => {
    setBanner({ text, tone });
    setLiveStatus(text);
  }, []);

  const backend = useBackendStatus();
  const saved = useSavedCase();
  const voice = useVoiceRecorder(
    useCallback(
      (duration: string) => setLiveStatus(translate(lang, "voiceRecorded", { duration })),
      [lang],
    ),
  );
  const attachments = useAttachments(
    useCallback(
      (reason, name) => setBanner({ text: translate(lang, reason, { name }), tone: "error" }),
      [lang],
    ),
  );

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  const openStoredCase = async (caseId: string) => {
    setBanner(null);
    const stored = await saved.open(caseId);
    if (!stored) {
      setBanner({ text: t("caseLoadFailed"), tone: "error" });
      return;
    }
    setLang(stored.result.language);
    setConfirmed(stored.result);
    setChecklist(stored.result.medication_allergy_checklist || []);
    setExtracted(null);
    setCurrentStep(3);
  };

  // Load recent links and open a shared /?case=<id> link once on mount.
  useEffect(() => {
    saved.refreshRecent();
    const caseId = new URLSearchParams(window.location.search).get("case");
    if (isValidCaseId(caseId)) void openStoredCase(caseId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on first load only
  }, []);

  const clearIntake = () => {
    attachments.clear();
    voice.clear();
    setNotes("");
    setSelectedDemoId(null);
  };

  const runAnalyze = async (demoId?: string, text?: string, language?: SupportedLanguage) => {
    setBanner(null);
    const activeLang = language || lang;
    const input = {
      text: (text ?? notes).trim(),
      language: activeLang,
      demoCaseId: demoId ?? selectedDemoId ?? "",
      files: attachments.files.map((entry) => entry.file),
      audio: voice.audioBlob,
    };
    if (isEmptyIntake(input)) {
      setBanner({ text: translate(activeLang, "inputRequiredError"), tone: "error" });
      return;
    }

    setIsAnalyzing(true);
    setLoadingStage(1);
    const stage2 = window.setTimeout(() => setLoadingStage(2), 1100);
    const stage3 = window.setTimeout(() => setLoadingStage(3), 2400);
    try {
      const data = await analyzeIntake(buildAnalyzeForm(input));
      setAnalysis(data);
      setExtracted(structuredClone(data.extracted));
      setConfirmed(null);
      setUserChecked(false);
      if (data.disclaimer) setDisclaimer(data.disclaimer);
      setCurrentStep(2);
      setLiveStatus(translate(activeLang, "step2Title"));
      scrollToTop();
    } catch (err) {
      setBanner({ text: errorText(err, translate(activeLang, "errorAnalyze")), tone: "error" });
    } finally {
      window.clearTimeout(stage2);
      window.clearTimeout(stage3);
      setIsAnalyzing(false);
    }
  };

  const runDemo = (demo: DemoCaseItem) => {
    setNotes(demo.input_text);
    setSelectedDemoId(demo.id);
    setLang(demo.language);
    void runAnalyze(demo.id, demo.input_text, demo.language);
  };

  const confirm = async () => {
    if (!analysis || !extracted || !userChecked) return;
    setBanner(null);
    setIsConfirming(true);
    const body: ConfirmRequest = {
      analysis_id: analysis.analysis_id,
      confirmation_token: analysis.confirmation_token,
      user_confirmed: true,
      language: lang,
      extracted: withoutBlankRows(extracted),
    };
    try {
      const data = await confirmIntake(body);
      saved.trackConfirmed(body);
      setConfirmed(data);
      setChecklist(data.medication_allergy_checklist || []);
      setCurrentStep(3);
      setLiveStatus(t("verifiedBannerTitle"));
      scrollToTop();
    } catch (err) {
      setBanner({ text: errorText(err, t("errorConfirm")), tone: "error" });
    } finally {
      setIsConfirming(false);
    }
  };

  const wipeMemory = () => {
    clearIntake();
    setAnalysis(null);
    setExtracted(null);
    setConfirmed(null);
    setChecklist([]);
    setUserChecked(false);
    setDisclaimer(null);
    saved.trackConfirmed(null);
    clearCaseFromUrl();
    setCurrentStep(1);
    notify(t("memoryWipedToast"), "success");
  };

  const saveCase = async () => {
    if (!confirmed) return;
    setBanner(null);
    try {
      await saved.save(confirmed);
      setLiveStatus(t("caseSavedTitle"));
    } catch (err) {
      setBanner({ text: errorText(err, t("errorSave")), tone: "error" });
    }
  };

  const deleteCase = async () => {
    try {
      await saved.remove();
      notify(t("caseDeletedToast"), "success");
    } catch (err) {
      setBanner({ text: errorText(err, t("errorDelete")), tone: "error" });
    }
  };

  const copySummary = async (summary: ConfirmResponse) => {
    await copyText(handoffPlainText(summary));
    notify(t("copiedFeedback"), "success");
  };

  const copyShareLink = async () => {
    if (!saved.savedCase) return;
    await copyText(caseShareUrl(saved.savedCase.case_id));
    notify(t("copiedFeedback"), "success");
  };

  const toggleChecklist = (id: string) =>
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item)),
    );

  const voiceStatusText =
    voice.status === "voiceRecorded"
      ? t("voiceRecorded", { duration: voice.recordedDuration })
      : t(voice.status);

  return {
    lang,
    setLang,
    isDark,
    toggleTheme: () => setIsDark((d) => !d),
    currentStep,
    setCurrentStep,
    notes,
    updateNotes: (val: string) => {
      setNotes(val);
      setSelectedDemoId(null);
    },
    backend,
    saved,
    voice,
    voiceStatusText,
    attachments,
    isAnalyzing,
    loadingStageText: t(LOADING_STAGE_KEYS[loadingStage]),
    analysis,
    extracted,
    setExtracted,
    userChecked,
    setUserChecked,
    isConfirming,
    confirmed,
    checklist,
    toggleChecklist,
    disclaimer,
    banner,
    dismissBanner: () => setBanner(null),
    liveStatus,
    t,
    openStoredCase,
    runAnalyze,
    runDemo,
    clearAll: () => {
      clearIntake();
      setBanner(null);
    },
    addFiles: (incoming: FileList | File[]) => {
      setBanner(null);
      attachments.add(incoming);
    },
    confirm,
    wipeMemory,
    saveCase,
    deleteCase,
    copySummary,
    copyShareLink,
  };
}
