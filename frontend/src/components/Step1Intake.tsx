"use client";

import React from "react";
import { translate, type TranslationKey } from "@/lib/i18n";
import type { DemoCaseItem, SupportedLanguage } from "@/lib/types";
import { DemoCasesGrid } from "./intake/DemoCasesGrid";
import { FileDropzone, type AttachedFile } from "./intake/FileDropzone";
import { NotesField } from "./intake/NotesField";
import { VoiceRecorderPanel } from "./intake/VoiceRecorderPanel";

export type { AttachedFile };

interface Step1IntakeProps {
  lang: SupportedLanguage;
  demoCases: DemoCaseItem[];
  demoLoading: boolean;
  notes: string;
  onNotesChange: (value: string) => void;
  files: AttachedFile[];
  onAddFiles: (incoming: FileList | File[]) => void;
  onRemoveFile: (index: number) => void;
  audioBlob: Blob | null;
  audioUrl: string | null;
  voiceStatusText: string;
  isRecording: boolean;
  recordSeconds: number;
  onToggleRecording: () => void;
  onClearAudio: () => void;
  isAnalyzing: boolean;
  loadingStageText: string;
  onRunDemo: (demo: DemoCaseItem) => void;
  onAnalyze: () => void;
  onClearAll: () => void;
}

/** Step 1: multimodal clinical intake (demo scenarios, files, voice note, messy notes). */
export function Step1Intake({
  lang,
  demoCases,
  demoLoading,
  notes,
  onNotesChange,
  files,
  onAddFiles,
  onRemoveFile,
  audioBlob,
  audioUrl,
  voiceStatusText,
  isRecording,
  recordSeconds,
  onToggleRecording,
  onClearAudio,
  isAnalyzing,
  loadingStageText,
  onRunDemo,
  onAnalyze,
  onClearAll,
}: Step1IntakeProps) {
  const t = (key: TranslationKey, params?: Record<string, string | number>) =>
    translate(lang, key, params);

  return (
    <section className="page-enter flex flex-col gap-5" aria-labelledby="step1-heading">
      <div>
        <h2 id="step1-heading" className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">
          {t("step1Title")}
        </h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{t("step1Desc")}</p>
      </div>

      <DemoCasesGrid
        demoCases={demoCases}
        demoLoading={demoLoading}
        isAnalyzing={isAnalyzing}
        onRunDemo={onRunDemo}
        t={t}
      />

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <FileDropzone files={files} onAddFiles={onAddFiles} onRemoveFile={onRemoveFile} t={t} />
        <VoiceRecorderPanel
          audioBlob={audioBlob}
          audioUrl={audioUrl}
          voiceStatusText={voiceStatusText}
          isRecording={isRecording}
          recordSeconds={recordSeconds}
          onToggleRecording={onToggleRecording}
          onClearAudio={onClearAudio}
          t={t}
        />
      </div>

      <NotesField
        notes={notes}
        onNotesChange={onNotesChange}
        isAnalyzing={isAnalyzing}
        loadingStageText={loadingStageText}
        onAnalyze={onAnalyze}
        onClearAll={onClearAll}
        t={t}
      />
    </section>
  );
}
