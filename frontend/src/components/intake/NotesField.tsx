"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import type { TranslationKey } from "@/lib/i18n";
import { CARD_TITLE } from "../ui/styles";

interface NotesFieldProps {
  notes: string;
  onNotesChange: (value: string) => void;
  isAnalyzing: boolean;
  loadingStageText: string;
  onAnalyze: () => void;
  onClearAll: () => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

/** Multilingual messy-notes textarea, live analysis stage indicator, and primary submit CTA. */
export function NotesField({
  notes,
  onNotesChange,
  isAnalyzing,
  loadingStageText,
  onAnalyze,
  onClearAll,
  t,
}: NotesFieldProps) {
  return (
    <div className="glass-card rounded-card p-5">
      <label htmlFor="notes-input" className={CARD_TITLE}>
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
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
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
          {isAnalyzing && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {t("analyzeBtn")}
        </button>
      </div>
    </div>
  );
}
