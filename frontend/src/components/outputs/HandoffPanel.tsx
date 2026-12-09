"use client";

import React from "react";
import { Copy, Printer } from "lucide-react";
import type { Translate } from "@/lib/verification";
import type { ERHandoffSummary } from "@/lib/types";
import { CARD_TITLE, PRIMARY_PILL, SECONDARY_PILL } from "../ui/styles";

/** SBAR handoff (Situation, Background, Assessment, Recommendation) for the ER team. */
export function HandoffPanel({ sbar, onCopy, t }: { sbar: ERHandoffSummary; onCopy: () => void; t: Translate }) {
  const sections = [
    { title: t("sbarSituation"), body: sbar.situation },
    { title: t("sbarBackground"), body: sbar.background },
    { title: t("sbarAssessment"), body: sbar.assessment },
    { title: t("sbarRecommendation"), body: sbar.recommendation },
  ];
  return (
    <>
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <h3 className={CARD_TITLE}>{t("tabHandoff")}</h3>
        <div className="no-print flex gap-2">
          <button type="button" onClick={onCopy} className={SECONDARY_PILL}>
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            {t("copySummaryBtn")}
          </button>
          <button type="button" onClick={() => window.print()} className={PRIMARY_PILL}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            {t("printBtn")}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {sections.map((section) => (
          <div key={section.title} className="surface-muted rounded-xl p-4">
            <h4 className="mb-1.5 font-heading text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              {section.title}
            </h4>
            <p className="whitespace-pre-line text-sm leading-relaxed">{section.body}</p>
          </div>
        ))}
      </div>
    </>
  );
}
