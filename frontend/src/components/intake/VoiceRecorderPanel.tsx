"use client";

import React from "react";
import { Mic, Square, Trash2 } from "lucide-react";
import type { TranslationKey } from "@/lib/i18n";
import { formatTimer } from "@/lib/intake";
import { CARD_TITLE } from "../ui/styles";

interface VoiceRecorderPanelProps {
  audioBlob: Blob | null;
  audioUrl: string | null;
  voiceStatusText: string;
  isRecording: boolean;
  recordSeconds: number;
  onToggleRecording: () => void;
  onClearAudio: () => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

/** Browser MediaRecorder voice note capture with live timer and audio playback preview. */
export function VoiceRecorderPanel({
  audioBlob,
  audioUrl,
  voiceStatusText,
  isRecording,
  recordSeconds,
  onToggleRecording,
  onClearAudio,
  t,
}: VoiceRecorderPanelProps) {
  return (
    <div className="glass-card rounded-card p-5">
      <h3 className={CARD_TITLE}>{t("voiceTitle")}</h3>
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
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                {t("voiceStop")}
              </>
            ) : (
              <>
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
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
            {formatTimer(recordSeconds)}
          </span>

          {audioBlob && (
            <button
              type="button"
              onClick={onClearAudio}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-black/15 px-3 py-1 text-xs font-semibold hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              {t("voiceClear")}
            </button>
          )}
        </div>

        <p className="text-xs text-neutral-600 dark:text-neutral-300" aria-live="polite">
          {voiceStatusText}
        </p>

        {audioUrl && (
          <audio src={audioUrl} controls aria-label={t("voiceTitle")} className="h-9 w-full" />
        )}
      </div>
    </div>
  );
}
