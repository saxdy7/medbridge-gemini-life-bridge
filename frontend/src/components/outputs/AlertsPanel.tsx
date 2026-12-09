"use client";

import React from "react";
import { PhoneCall } from "lucide-react";
import type { Translate } from "@/lib/verification";
import type { ClinicalAlert, TriageLevel } from "@/lib/types";
import { AlertCard } from "../verify/badges";

const CALL_LINK =
  "no-print inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-transform hover:scale-[1.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-95";

/** Emergency call-out (112 / 108) and every red-flag alert, most urgent first. */
export function AlertsPanel({ alerts, triage, t }: { alerts: ClinicalAlert[]; triage: TriageLevel; t: Translate }) {
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-700 p-4 text-white">
        <div className="flex items-start gap-3">
          <PhoneCall className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <h3 className="font-heading text-base font-bold">{t("emergencyCalloutTitle")}</h3>
            <p className="text-xs opacity-95">{t("emergencyCalloutDesc")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-white px-3 py-1 text-xs font-bold uppercase tracking-wider text-red-800">
            {t("triageLevelLabel")}: {triage}
          </span>
          <a href="tel:112" className={`${CALL_LINK} bg-white text-red-800 shadow-sm`}>
            <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
            {t("callEmergencyBtn")}
          </a>
          <a href="tel:108" className={`${CALL_LINK} border border-white/70 text-white`} aria-label={t("callAmbulanceLabel")}>
            108
          </a>
        </div>
      </div>

      {alerts.length === 0 ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-300">{t("noRedFlagsAction")}</p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {alerts.map((alert, i) => (
            <AlertCard key={i} alert={alert} actionLabel={t("immediateActionLabel")} />
          ))}
        </div>
      )}
    </>
  );
}
