"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RecentCases } from "@/components/RecentCases";
import { SaveCaseCard } from "@/components/SaveCaseCard";
import { StatusBanner, type Banner } from "@/components/StatusBanner";
import { Step1Intake } from "@/components/Step1Intake";
import { Step2Verify } from "@/components/Step2Verify";
import { Step3Outputs } from "@/components/Step3Outputs";
import { TopNav } from "@/components/TopNav";
import { useAttachments } from "@/hooks/useAttachments";
import { useBackendStatus } from "@/hooks/useBackendStatus";
import { clearCaseFromUrl, useSavedCase } from "@/hooks/useSavedCase";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";
import { analyzeIntake, confirmIntake, type ConfirmRequest } from "@/lib/api";
import { caseShareUrl, isValidCaseId } from "@/lib/cases";
import { translate, type TranslationKey } from "@/lib/i18n";
import { buildAnalyzeForm, isEmptyIntake, withoutBlankRows } from "@/lib/intake";
import type {
  AnalyzeResponse,
  ChecklistItem,
  ConfirmResponse,
  DemoCaseItem,
  ExtractedMedicalData,
  SupportedLanguage,
} from "@/lib/types";

type Step = 1 | 2 | 3;
type LoadingStage = 1 | 2 | 3;

const LOADING_STAGE_KEYS: Record<LoadingStage, TranslationKey> = {
  1: "loadingStage1",
  2: "loadingStage2",
  3: "loadingStage3",
};

const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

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
 * MedBridge single-page flow: 1 intake -> 2 verify (human in the loop) -> 3 verified outputs.
 * State lives here; recording, attachments, backend status and saved links live in hooks.
 */
export default function MedBridgePage() {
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

  const t = (key: TranslationKey, params?: Record<string, string | number>) => translate(lang, key, params);

  /** Show a banner and announce it to screen readers. */
  const notify = (text: string, tone: Banner["tone"]) => {
    setBanner({ text, tone });
    setLiveStatus(text);
  };

  const backend = useBackendStatus();
  const saved = useSavedCase();
  const voice = useVoiceRecorder(
    useCallback((duration: string) => setLiveStatus(translate(lang, "voiceRecorded", { duration })), [lang]),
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

  const showStoredCase = async (caseId: string) => {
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

  // Links remembered on this device, and open a shared link (/?case=<id>) once on load.
  useEffect(() => {
    saved.refreshRecent();
    const caseId = new URLSearchParams(window.location.search).get("case");
    if (isValidCaseId(caseId)) void showStoredCase(caseId);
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
      setBanner({ text: errorText(err, "Unable to complete analysis."), tone: "error" });
    } finally {
      window.clearTimeout(stage2);
      window.clearTimeout(stage3);
      setIsAnalyzing(false);
    }
  };

  const handleConfirm = async () => {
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
      setBanner({ text: errorText(err, "Could not unlock verified outputs."), tone: "error" });
    } finally {
      setIsConfirming(false);
    }
  };

  const handleWipeMemory = () => {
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

  const handleSaveCase = async () => {
    if (!confirmed) return;
    setBanner(null);
    try {
      await saved.save(confirmed);
      setLiveStatus(t("caseSavedTitle"));
    } catch (err) {
      setBanner({ text: errorText(err, "Could not save."), tone: "error" });
    }
  };

  const handleDeleteCase = async () => {
    try {
      await saved.remove();
      notify(t("caseDeletedToast"), "success");
    } catch (err) {
      setBanner({ text: errorText(err, "Could not delete."), tone: "error" });
    }
  };

  const handleCopySummary = async (summary: ConfirmResponse) => {
    const sbar = summary.er_handoff_summary;
    await copyText(
      sbar.plain_text || [sbar.situation, sbar.background, sbar.assessment, sbar.recommendation].join("\n\n"),
    );
    notify(t("copiedFeedback"), "success");
  };

  const voiceStatusText =
    voice.status === "voiceRecorded" ? t("voiceRecorded", { duration: voice.recordedDuration }) : t(voice.status);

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
        health={backend.health}
        healthError={backend.healthError}
        currentStep={currentStep}
        hasAnalysis={Boolean(analysis)}
        hasConfirmed={Boolean(confirmed)}
        onStepChange={setCurrentStep}
      />

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl px-4 pb-14">
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {liveStatus}
        </div>

        {banner && <StatusBanner banner={banner} dismissLabel="Dismiss alert" onDismiss={() => setBanner(null)} />}

        {currentStep === 1 && (
          <>
            <Step1Intake
              lang={lang}
              demoCases={backend.demoCases}
              demoLoading={backend.demoLoading}
              notes={notes}
              onNotesChange={(val) => {
                setNotes(val);
                setSelectedDemoId(null);
              }}
              files={attachments.files}
              onAddFiles={(incoming) => {
                setBanner(null);
                attachments.add(incoming);
              }}
              onRemoveFile={attachments.remove}
              audioBlob={voice.audioBlob}
              audioUrl={voice.audioUrl}
              voiceStatusText={voiceStatusText}
              isRecording={voice.isRecording}
              recordSeconds={voice.recordSeconds}
              onToggleRecording={() => void voice.toggle()}
              onClearAudio={voice.clear}
              isAnalyzing={isAnalyzing}
              loadingStageText={t(LOADING_STAGE_KEYS[loadingStage])}
              onRunDemo={(demo: DemoCaseItem) => {
                setNotes(demo.input_text);
                setSelectedDemoId(demo.id);
                setLang(demo.language);
                void runAnalyze(demo.id, demo.input_text, demo.language);
              }}
              onAnalyze={() => void runAnalyze()}
              onClearAll={() => {
                clearIntake();
                setBanner(null);
              }}
            />
            <div className="mt-5">
              <RecentCases
                lang={lang}
                cases={saved.recentCases}
                onOpen={(id) => void showStoredCase(id)}
                onForget={saved.forget}
              />
            </div>
          </>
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
          <>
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
              onCopySummary={() => void handleCopySummary(confirmed)}
              onWipeMemory={handleWipeMemory}
              isSaved={Boolean(saved.savedCase)}
            />
            <div className="mt-5">
              <SaveCaseCard
                lang={lang}
                saved={saved.savedCase}
                canSave={saved.canSave}
                isSaving={saved.isSaving}
                shareUrl={saved.savedCase ? caseShareUrl(saved.savedCase.case_id) : null}
                onSave={() => void handleSaveCase()}
                onCopyLink={async () => {
                  if (!saved.savedCase) return;
                  await copyText(caseShareUrl(saved.savedCase.case_id));
                  notify(t("copiedFeedback"), "success");
                }}
                onDelete={() => void handleDeleteCase()}
              />
            </div>
          </>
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
