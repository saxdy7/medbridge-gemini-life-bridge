"use client";

import React, { useRef, useState } from "react";
import {
  ArrowRight,
  FileText,
  Loader2,
  Mic,
  Square,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { translate } from "@/lib/i18n";
import type { DemoCaseItem, SupportedLanguage } from "@/lib/types";

export interface AttachedFile {
  file: File;
  objectUrl: string | null;
}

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

const DEMO_TINTS = ["tint-sky", "tint-coral", "tint-lime"];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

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
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
    translate(lang, key, params);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  return (
    <section className="page-enter flex flex-col gap-5" aria-labelledby="step1-heading">
      <div>
        <h2 id="step1-heading" className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">
          {t("step1Title")}
        </h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{t("step1Desc")}</p>
      </div>

      {/* Cognify Tint-Tile One-Click Demo Cases */}
      <div className="glass-card rounded-card p-5">
        <div className="mb-3">
          <h3 className="font-heading text-base font-bold">{t("demoSectionTitle")}</h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">{t("demoSectionHint")}</p>
        </div>

        {demoLoading ? (
          <p className="text-sm text-neutral-500">{t("demoLoading")}</p>
        ) : demoCases.length === 0 ? (
          <p className="text-sm text-neutral-500">{t("demoUnavailable")}</p>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {demoCases.map((c, idx) => (
              <button
                key={c.id}
                type="button"
                disabled={isAnalyzing}
                onClick={() => onRunDemo(c)}
                className={`${DEMO_TINTS[idx % DEMO_TINTS.length]} group flex flex-col justify-between gap-3 rounded-2xl border border-black/5 p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.985] disabled:opacity-60 dark:border-white/10`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-neutral-900 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white dark:bg-white dark:text-neutral-950">
                    {c.language.toUpperCase()}
                  </span>
                  {c.input_type && (
                    <span className="rounded-full bg-black/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider dark:bg-white/15">
                      {c.input_type}
                    </span>
                  )}
                </div>

                <div>
                  <div className="font-heading text-base font-bold leading-snug">{c.title}</div>
                  <p className="mt-1 text-xs opacity-85">{c.subtitle}</p>
                </div>

                <span className="inline-flex items-center gap-1 text-xs font-bold">
                  {t("demoRunBtn")}
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Multimodal Upload + Voice Recorder */}
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        {/* Photo / PDF Upload */}
        <div className="glass-card rounded-card p-5">
          <h3 className="font-heading text-base font-bold">{t("uploadTitle")}</h3>
          <div
            role="region"
            aria-label="File upload dropzone"
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files?.length) onAddFiles(e.dataTransfer.files);
            }}
            className={`mt-3 rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
              dragOver
                ? "border-emerald-500 bg-emerald-500/10"
                : "border-black/15 bg-black/[0.02] dark:border-white/15 dark:bg-white/[0.03]"
            }`}
          >
            <Upload className="mx-auto mb-2 h-5 w-5 text-neutral-500" aria-hidden="true" />
            <p className="mb-2.5 text-sm text-neutral-600 dark:text-neutral-300">
              {t("uploadDropText")}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              multiple
              tabIndex={-1}
              aria-label={t("uploadTitle")}
              className="sr-only"
              onChange={(e) => {
                if (e.target.files?.length) onAddFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-black/15 bg-white px-4 py-1.5 text-xs font-semibold text-neutral-900 shadow-sm transition-transform hover:bg-neutral-50 active:scale-95 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
            >
              {t("uploadBrowseBtn")}
            </button>
            <p className="mt-2.5 text-[11px] text-neutral-500 dark:text-neutral-400">
              {t("uploadLimits")}
            </p>
          </div>

          {files.length > 0 && (
            <div className="mt-3 flex flex-col gap-2" aria-live="polite">
              {files.map((entry, idx) => (
                <div
                  key={`${entry.file.name}-${idx}`}
                  className="surface-muted flex items-center gap-2.5 rounded-xl p-2"
                >
                  {entry.objectUrl ? (
                    // Local blob: preview of the user's own upload; next/image cannot optimise blob URLs.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={entry.objectUrl}
                      alt={entry.file.name}
                      className="h-9 w-9 shrink-0 rounded-lg border border-black/10 object-cover"
                    />
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/15 text-blue-700 dark:text-blue-300">
                      <FileText className="h-4 w-4" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold">{entry.file.name}</div>
                    <div className="text-[11px] text-neutral-500">{formatBytes(entry.file.size)}</div>
                  </div>
                  <button
                    type="button"
                    aria-label={`${t("removeFile")}: ${entry.file.name}`}
                    onClick={() => onRemoveFile(idx)}
                    className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Voice Note Recorder */}
        <div className="glass-card rounded-card p-5">
          <h3 className="font-heading text-base font-bold">{t("voiceTitle")}</h3>
          <div className="surface-muted mt-3 flex flex-col gap-3 rounded-xl p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onToggleRecording}
                className={`inline-flex min-h-[36px] items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold transition-transform active:scale-95 ${
                  isRecording
                    ? "bg-red-700 text-white hover:bg-red-800"
                    : "bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950"
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" />
                    {t("voiceStop")}
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5" />
                    {t("voiceStart")}
                  </>
                )}
              </button>

              <span
                className={`rounded-full border px-3 py-1 font-mono text-xs font-bold ${
                  isRecording
                    ? "border-red-400 bg-red-500/15 text-red-700 dark:text-red-300"
                    : "border-black/10 bg-white/70 dark:border-white/10 dark:bg-white/5"
                }`}
              >
                {formatDuration(recordSeconds)}
              </span>

              {audioBlob && (
                <button
                  type="button"
                  onClick={onClearAudio}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-black/15 px-3 py-1 text-xs font-semibold hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
                >
                  <Trash2 className="h-3 w-3" />
                  {t("voiceClear")}
                </button>
              )}
            </div>

            <p className="text-xs text-neutral-600 dark:text-neutral-300" aria-live="polite">
              {voiceStatusText}
            </p>

            {audioUrl && (
              <audio
                src={audioUrl}
                controls
                aria-label="Recorded voice note playback"
                className="h-9 w-full"
              />
            )}
          </div>
        </div>
      </div>

      {/* Typed Messy Notes */}
      <div className="glass-card rounded-card p-5">
        <label htmlFor="notes-input" className="font-heading text-base font-bold">
          {t("notesTitle")}
        </label>
        <textarea
          id="notes-input"
          rows={5}
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          placeholder={t("notesPlaceholder")}
          className="mt-2.5 w-full resize-y rounded-xl border border-black/15 bg-white/90 p-3.5 text-sm leading-relaxed text-neutral-900 placeholder:text-neutral-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-white/15 dark:bg-neutral-950/60 dark:text-white dark:placeholder:text-neutral-500"
        />

        {isAnalyzing && (
          <div
            role="status"
            aria-live="polite"
            className="mt-3 flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-800 dark:text-emerald-300"
          >
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            <span>{loadingStageText}</span>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={onClearAll}
            className="inline-flex min-h-[40px] items-center rounded-full border border-black/15 bg-white/70 px-4 py-2 text-sm font-semibold transition-all hover:bg-black/5 active:scale-95 disabled:opacity-50 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10"
          >
            {t("clearInputBtn")}
          </button>

          <button
            type="button"
            disabled={isAnalyzing}
            onClick={onAnalyze}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-neutral-900 px-6 py-2 text-sm font-semibold text-white shadow-md transition-all hover:bg-neutral-800 active:scale-95 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            {isAnalyzing && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("analyzeBtn")}
          </button>
        </div>
      </div>
    </section>
  );
}
