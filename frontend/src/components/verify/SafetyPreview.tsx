"use client";

import React from "react";
import { ShieldAlert } from "lucide-react";
import type { Translate } from "@/lib/verification";
import type { SafetyEngineResult } from "@/lib/types";
import { AlertCard, severityClasses } from "./badges";

/** Layer 4: deterministic red flags, allergy conflicts and drug interactions, before confirmation. */
export function SafetyPreview({ safety, t }: { safety: SafetyEngineResult; t: Translate }) {
  const alerts = [...safety.red_flags, ...safety.allergy_conflicts, ...safety.drug_interactions];
  return (
    <div className="glass-card rounded-card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
          <h3 className="font-heading text-base font-bold">{t("safetyPreviewTitle")}</h3>
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${severityClasses(
            safety.triage_level,
          )}`}
        >
          {alerts.length} · {safety.triage_level}
        </span>
      </div>

      {alerts.length === 0 ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{t("noSafetyIssues")}</p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {alerts.map((alert, i) => (
            <AlertCard key={i} alert={alert} actionLabel={t("immediateActionLabel")} />
          ))}
        </div>
      )}
    </div>
  );
}
