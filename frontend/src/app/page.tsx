"use client";

import React from "react";
import { RecentCases } from "@/components/RecentCases";
import { SaveCaseCard } from "@/components/SaveCaseCard";
import { StatusBanner } from "@/components/StatusBanner";
import { Step1Intake } from "@/components/Step1Intake";
import { Step2Verify } from "@/components/Step2Verify";
import { Step3Outputs } from "@/components/Step3Outputs";
import { TopNav } from "@/components/TopNav";
import { useMedBridgeFlow } from "@/hooks/useMedBridgeFlow";
import { caseShareUrl } from "@/lib/cases";

/**
 * MedBridge single-page shell: 1 intake -> 2 verify (human in the loop) -> 3 verified outputs.
 * Flow orchestration lives in useMedBridgeFlow; step UIs live in Step1Intake/Step2Verify/Step3Outputs.
 */
export default function MedBridgePage() {
  const flow = useMedBridgeFlow();
  const { t } = flow;

  return (
    <div className="min-h-screen">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-neutral-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        {t("skipToMain")}
      </a>

      <TopNav
        lang={flow.lang}
        onLangChange={flow.setLang}
        isDark={flow.isDark}
        onToggleTheme={flow.toggleTheme}
        health={flow.backend.health}
        healthError={flow.backend.healthError}
        currentStep={flow.currentStep}
        hasAnalysis={Boolean(flow.analysis)}
        hasConfirmed={Boolean(flow.confirmed)}
        onStepChange={flow.setCurrentStep}
      />

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl px-4 pb-14">
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {flow.liveStatus}
        </div>

        {flow.banner && (
          <StatusBanner
            banner={flow.banner}
            dismissLabel={t("dismissAlert")}
            onDismiss={flow.dismissBanner}
          />
        )}

        {flow.currentStep === 1 && (
          <>
            <Step1Intake
              lang={flow.lang}
              demoCases={flow.backend.demoCases}
              demoLoading={flow.backend.demoLoading}
              notes={flow.notes}
              onNotesChange={flow.updateNotes}
              files={flow.attachments.files}
              onAddFiles={flow.addFiles}
              onRemoveFile={flow.attachments.remove}
              audioBlob={flow.voice.audioBlob}
              audioUrl={flow.voice.audioUrl}
              voiceStatusText={flow.voiceStatusText}
              isRecording={flow.voice.isRecording}
              recordSeconds={flow.voice.recordSeconds}
              onToggleRecording={() => void flow.voice.toggle()}
              onClearAudio={flow.voice.clear}
              isAnalyzing={flow.isAnalyzing}
              loadingStageText={flow.loadingStageText}
              onRunDemo={flow.runDemo}
              onAnalyze={() => void flow.runAnalyze()}
              onClearAll={flow.clearAll}
            />
            <div className="mt-5">
              <RecentCases
                lang={flow.lang}
                cases={flow.saved.recentCases}
                onOpen={(id) => void flow.openStoredCase(id)}
                onForget={flow.saved.forget}
              />
            </div>
          </>
        )}

        {flow.currentStep === 2 && flow.analysis && flow.extracted && (
          <Step2Verify
            lang={flow.lang}
            analysis={flow.analysis}
            extracted={flow.extracted}
            isConfirmed={Boolean(flow.confirmed)}
            userChecked={flow.userChecked}
            isConfirming={flow.isConfirming}
            onExtractedChange={flow.setExtracted}
            onUserCheckedChange={flow.setUserChecked}
            onConfirm={() => void flow.confirm()}
            onBack={() => flow.setCurrentStep(1)}
          />
        )}

        {flow.currentStep === 3 && flow.confirmed && (
          <>
            <Step3Outputs
              lang={flow.lang}
              confirmed={flow.confirmed}
              extracted={flow.extracted}
              checklist={flow.checklist}
              onToggleChecklist={flow.toggleChecklist}
              onCopySummary={() => void flow.copySummary(flow.confirmed!)}
              onWipeMemory={flow.wipeMemory}
              isSaved={Boolean(flow.saved.savedCase)}
            />
            <div className="mt-5">
              <SaveCaseCard
                lang={flow.lang}
                saved={flow.saved.savedCase}
                canSave={flow.saved.canSave}
                isSaving={flow.saved.isSaving}
                shareUrl={flow.saved.savedCase ? caseShareUrl(flow.saved.savedCase.case_id) : null}
                onSave={() => void flow.saveCase()}
                onCopyLink={() => void flow.copyShareLink()}
                onDelete={() => void flow.deleteCase()}
              />
            </div>
          </>
        )}
      </main>

      <footer className="mx-auto max-w-6xl border-t border-black/10 px-4 py-5 text-xs text-neutral-600 dark:border-white/10 dark:text-neutral-400">
        <p>{flow.disclaimer || t("disclaimerDefault")}</p>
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
