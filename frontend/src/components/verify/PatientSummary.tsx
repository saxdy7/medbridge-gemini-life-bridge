"use client";

import React from "react";
import type { Translate } from "@/lib/verification";
import type { ExtractedMedicalData } from "@/lib/types";
import { QuotePill } from "./badges";

/** Patient identifiers and the chief complaint with its source quote. */
export function PatientSummary({ extracted, t }: { extracted: ExtractedMedicalData; t: Translate }) {
  const fields = [
    { label: t("fieldPatientName"), value: extracted.patient_name },
    { label: t("fieldAgeSex"), value: extracted.age_sex },
    { label: t("fieldBloodGroup"), value: extracted.blood_group },
    { label: t("fieldEmergencyContact"), value: extracted.emergency_contact },
  ];
  return (
    <div className="glass-card rounded-card p-5">
      <div className="mb-3">
        <h3 className="font-heading text-base font-bold">{t("reviewTitle")}</h3>
        <p className="text-xs text-neutral-600 dark:text-neutral-400">{t("reviewHint")}</p>
      </div>

      <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-500">{t("patientInfoTitle")}</h4>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {fields.map((f) => (
          <div key={f.label} className="surface-muted rounded-xl p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">{f.label}</div>
            <div className="mt-0.5 text-sm font-semibold">{f.value || t("notProvided")}</div>
          </div>
        ))}
      </div>

      <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
          {t("fieldChiefComplaint")}
        </div>
        <div className="mt-0.5 mb-2 text-sm font-semibold">{extracted.chief_complaint || t("notProvided")}</div>
        {extracted.chief_complaint && (
          <QuotePill
            quote={extracted.chief_complaint_quote}
            label={t("sourceQuoteLabel")}
            ungroundedLabel={t("ungroundedBadge")}
          />
        )}
      </div>
    </div>
  );
}
