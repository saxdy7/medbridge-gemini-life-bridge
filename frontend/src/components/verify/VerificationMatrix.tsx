"use client";

import React from "react";
import { buildMatrixLayers, type LayerTone, type Translate } from "@/lib/verification";
import type { AnalyzeResponse } from "@/lib/types";
import { severityClasses } from "./badges";

const TONE_BG: Record<LayerTone, string> = {
  critical: "border-red-300 bg-red-50/80 dark:border-red-500/40 dark:bg-red-500/15",
  warn: "border-amber-300 bg-amber-50/80 dark:border-amber-500/40 dark:bg-amber-500/15",
  pass: "border-emerald-300 bg-emerald-50/80 dark:border-emerald-500/40 dark:bg-emerald-500/15",
};

function NoteList({ title, items, titleClass }: { title: string; items: string[]; titleClass: string }) {
  if (items.length === 0) return null;
  return (
    <div>
      <div className={`text-xs font-bold uppercase tracking-wider ${titleClass}`}>{title}</div>
      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/** The five verification layers at a glance, plus the Pass 2 auditor's notes. */
export function VerificationMatrix({
  analysis,
  isConfirmed,
  t,
}: {
  analysis: AnalyzeResponse;
  isConfirmed: boolean;
  t: Translate;
}) {
  const layers = buildMatrixLayers(analysis.verification, isConfirmed, t);
  const auditor = analysis.verification.layer3_gemini_auditor;
  const isLive = analysis.mode === "gemini_live";
  const hasNotes = auditor.discrepancies.length > 0 || auditor.missing_critical_info.length > 0;

  return (
    <div className="glass-card rounded-card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-heading text-base font-bold">{t("matrixTitle")}</h3>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${severityClasses(
            isLive ? "VERIFIED" : "INFO",
          )}`}
        >
          {isLive ? t("modeLive") : t("modeDemo")}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
        {layers.map((layer) => (
          <div key={layer.name} className={`flex flex-col gap-1.5 rounded-xl border p-3 ${TONE_BG[layer.tone]}`}>
            <div className="text-xs font-bold">{layer.name}</div>
            <span
              className={`w-fit rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${severityClasses(
                layer.badgeSev,
              )}`}
            >
              {layer.badge}
            </span>
            <div className="text-[11px] text-neutral-600 dark:text-neutral-300">{layer.detail}</div>
          </div>
        ))}
      </div>

      {(auditor.summary || hasNotes) && (
        <div className="surface-muted mt-3.5 rounded-xl p-3.5 text-sm">
          {auditor.summary && <p className="font-semibold">{auditor.summary}</p>}
          {hasNotes && (
            <div className="mt-2.5 grid grid-cols-1 gap-3 md:grid-cols-2">
              <NoteList
                title={t("auditorDiscrepancies")}
                items={auditor.discrepancies}
                titleClass="text-amber-700 dark:text-amber-300"
              />
              <NoteList
                title={t("auditorMissing")}
                items={auditor.missing_critical_info}
                titleClass="text-neutral-600 dark:text-neutral-300"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
