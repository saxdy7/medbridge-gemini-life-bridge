"use client";

import React from "react";
import { languageLabel, translate, type TranslationKey } from "@/lib/i18n";
import { USER_ADDED_QUOTE } from "@/lib/verification";
import type { AllergyItem, AnalyzeResponse, ExtractedMedicalData, MedicationItem, SupportedLanguage } from "@/lib/types";
import { SeverityBadge } from "./verify/badges";
import { ConfirmationGate } from "./verify/ConfirmationGate";
import { EditableList } from "./verify/EditableList";
import { FactList } from "./verify/FactList";
import { PatientSummary } from "./verify/PatientSummary";
import { SafetyPreview } from "./verify/SafetyPreview";
import { VerificationMatrix } from "./verify/VerificationMatrix";

interface Step2VerifyProps {
  lang: SupportedLanguage;
  analysis: AnalyzeResponse;
  extracted: ExtractedMedicalData;
  isConfirmed: boolean;
  userChecked: boolean;
  isConfirming: boolean;
  onExtractedChange: (next: ExtractedMedicalData) => void;
  onUserCheckedChange: (checked: boolean) => void;
  onConfirm: () => void;
  onBack: () => void;
}

const blankMedication = (): MedicationItem => ({
  name: "",
  generic_name: "",
  dose: "",
  frequency: "",
  source_quote: USER_ADDED_QUOTE,
});

const blankAllergy = (): AllergyItem => ({
  substance: "",
  reaction: "",
  severity: "HIGH",
  source_quote: USER_ADDED_QUOTE,
});

/**
 * Step 2: show what was extracted and what each verification layer found, let the reviewer
 * correct medications and allergies, and require explicit human confirmation (Layer 5).
 */
export function Step2Verify({
  lang,
  analysis,
  extracted,
  isConfirmed,
  userChecked,
  isConfirming,
  onExtractedChange,
  onUserCheckedChange,
  onConfirm,
  onBack,
}: Step2VerifyProps) {
  const t = (key: TranslationKey, params?: Record<string, string | number>) => translate(lang, key, params);

  return (
    <section className="page-enter flex flex-col gap-5" aria-labelledby="step2-heading">
      <div>
        <h2 id="step2-heading" className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">
          {t("step2Title")}
        </h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{t("step2Desc")}</p>
      </div>

      {analysis.language !== lang && (
        <p
          role="status"
          className="rounded-xl border border-blue-300 bg-blue-50/90 px-4 py-2.5 text-xs font-semibold text-blue-800 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-200"
        >
          {t("analysisLangNotice", { lang: languageLabel(analysis.language) })}
        </p>
      )}

      <VerificationMatrix analysis={analysis} isConfirmed={isConfirmed} t={t} />
      <SafetyPreview safety={analysis.verification.layer4_safety_engine} t={t} />
      <PatientSummary extracted={extracted} t={t} />

      {/* Two independent stacking columns, so a short card never leaves a gap. On mobile the columns
          dissolve (display: contents) and order-* keeps the reading order:
          Medications, Allergies, Vitals, Symptoms & Conditions. */}
      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start">
        <div className="contents md:flex md:min-w-0 md:flex-col md:gap-4">
          <EditableList<MedicationItem>
            className="order-1 md:order-none"
            title={t("medicationsTitle")}
            addLabel={t("addMedicationBtn")}
            items={extracted.medications}
            gridClass="sm:grid-cols-[minmax(0,1.4fr)_minmax(0,0.85fr)_minmax(0,0.85fr)_auto]"
            fields={[
              {
                key: "name",
                placeholder: t("medNamePlaceholder"),
                emphasis: true,
                // A renamed drug must be re-resolved, so its generic name is cleared.
                patch: (name) => ({ name, generic_name: "" }),
              },
              { key: "dose", placeholder: t("medDosePlaceholder") },
              { key: "frequency", placeholder: t("medFreqPlaceholder") },
            ]}
            labelOf={(med) => med.name}
            blank={blankMedication}
            onChange={(medications) => onExtractedChange({ ...extracted, medications })}
            t={t}
          />
          <FactList
            className="glass-card rounded-card p-5 order-3 md:order-none"
            title={t("vitalsLabsTitle")}
            items={extracted.vitals_and_labs}
            renderHead={(vt) => (
              <>
                <strong className="text-sm">
                  {vt.name}: {vt.value} {vt.unit}
                </strong>
                {vt.flag && <SeverityBadge value={vt.flag} />}
              </>
            )}
            t={t}
          />
        </div>

        <div className="contents md:flex md:min-w-0 md:flex-col md:gap-4">
          <EditableList<AllergyItem>
            className="order-2 md:order-none"
            title={t("allergiesTitle")}
            addLabel={t("addAllergyBtn")}
            items={extracted.allergies}
            gridClass="sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_auto]"
            fields={[
              { key: "substance", placeholder: t("allergyNamePlaceholder"), emphasis: true },
              { key: "reaction", placeholder: t("allergyReactionPlaceholder") },
            ]}
            labelOf={(al) => al.substance}
            blank={blankAllergy}
            onChange={(allergies) => onExtractedChange({ ...extracted, allergies })}
            t={t}
          />
          <div className="glass-card rounded-card p-5 order-4 md:order-none">
            <FactList
              title={t("symptomsTitle")}
              items={extracted.symptoms}
              renderHead={(s) => (
                <>
                  <strong className="text-sm">
                    {s.description}
                    {s.onset ? ` (${s.onset})` : ""}
                  </strong>
                  {s.severity && <SeverityBadge value={s.severity} />}
                </>
              )}
              t={t}
            />
            <FactList
              className="mt-5"
              title={t("conditionsTitle")}
              items={extracted.conditions}
              renderHead={(c) => (
                <>
                  <strong className="text-sm">{c.name}</strong>
                  {c.status && (
                    <span className="rounded-full border border-black/10 bg-black/5 px-2 py-0.5 text-[10px] font-bold uppercase dark:border-white/10 dark:bg-white/10">
                      {c.status}
                    </span>
                  )}
                </>
              )}
              t={t}
            />
          </div>
        </div>
      </div>

      <ConfirmationGate
        userChecked={userChecked}
        isConfirming={isConfirming}
        onUserCheckedChange={onUserCheckedChange}
        onConfirm={onConfirm}
        onBack={onBack}
        t={t}
      />
    </section>
  );
}
