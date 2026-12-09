"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Lock, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { languageLabel, translate } from "@/lib/i18n";
import type {
  AnalyzeResponse,
  ClinicalAlert,
  ExtractedMedicalData,
  SupportedLanguage,
} from "@/lib/types";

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

function severityClasses(sev: string): string {
  const s = sev.toUpperCase();
  if (s === "CRITICAL" || s === "RED_IMMEDIATE") {
    return "border-red-300 bg-red-50 text-red-800 dark:border-red-500/40 dark:bg-red-500/20 dark:text-red-200";
  }
  if (s === "HIGH" || s === "ORANGE_URGENT" || s === "YELLOW_DELAYED") {
    return "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-200";
  }
  if (s === "VERIFIED" || s === "GREEN_STANDARD" || s === "NORMAL" || s === "PASS") {
    return "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-200";
  }
  return "border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-500/40 dark:bg-blue-500/20 dark:text-blue-200";
}

function QuotePill({
  quote,
  label,
  ungroundedLabel,
}: {
  quote: string;
  label: string;
  ungroundedLabel: string;
}) {
  const trimmed = (quote || "").trim();
  return (
    <div
      className={`inline-flex items-start gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
        trimmed
          ? "border-black/10 bg-white/75 text-neutral-700 dark:border-white/10 dark:bg-white/5 dark:text-neutral-300"
          : "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
      }`}
    >
      <strong className="shrink-0 text-emerald-700 dark:text-emerald-400">{label}:</strong>
      <span>{trimmed ? `“${trimmed}”` : ungroundedLabel}</span>
    </div>
  );
}

export function AlertCard({
  alert,
  actionLabel,
}: {
  alert: ClinicalAlert;
  actionLabel: string;
}) {
  const isCritical = alert.severity.toUpperCase() === "CRITICAL";
  return (
    <div
      className={`rounded-xl border border-l-4 p-3.5 ${
        isCritical
          ? "border-red-300 border-l-red-700 bg-red-50/90 dark:border-red-500/40 dark:border-l-red-400 dark:bg-red-500/15"
          : "border-amber-300 border-l-amber-600 bg-amber-50/90 dark:border-amber-500/40 dark:border-l-amber-400 dark:bg-amber-500/15"
      }`}
    >
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold">{alert.title || alert.category}</span>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${severityClasses(
            alert.severity,
          )}`}
        >
          {alert.severity}
        </span>
      </div>
      {alert.message && (
        <p className="text-xs text-neutral-700 dark:text-neutral-200">{alert.message}</p>
      )}
      {alert.action && (
        <p className="mt-1.5 text-xs font-semibold">
          {actionLabel}: {alert.action}
        </p>
      )}
    </div>
  );
}

const LANGUAGE_LABELS: Record<string, string> = { en: "English", hi: "हिन्दी", te: "తెలుగు" };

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
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
    translate(lang, key, params);

  const v = analysis.verification;
  const l1 = v.layer1_schema_valid;
  const l2 = v.layer2_quote_grounding;
  const l3 = v.layer3_gemini_auditor;
  const l4 = v.layer4_safety_engine;
  const l5 = isConfirmed || v.layer5_user_confirmed;

  const allAlerts = [...l4.red_flags, ...l4.allergy_conflicts, ...l4.drug_interactions];

  const matrixLayers = [
    {
      name: t("layer1Name"),
      tone: l1 ? "pass" : "critical",
      badge: l1 ? t("statusPass") : t("statusWarn"),
      badgeSev: l1 ? "VERIFIED" : "CRITICAL",
      detail: "Pydantic v2",
    },
    {
      name: t("layer2Name"),
      tone: l2.passed ? "pass" : "warn",
      badge: l2.passed ? t("statusPass") : t("statusWarn"),
      badgeSev: l2.passed ? "VERIFIED" : "HIGH",
      detail: t("factsGrounded", { grounded: l2.grounded_count, total: l2.total_facts }),
    },
    {
      name: t("layer3Name"),
      tone: l3.passed && l3.trust_score >= 75 ? "pass" : "warn",
      badge: t("trustScoreLabel", { score: l3.trust_score }),
      badgeSev: l3.passed && l3.trust_score >= 75 ? "VERIFIED" : "HIGH",
      detail: l3.passed ? t("statusPass") : t("statusWarn"),
    },
    {
      name: t("layer4Name"),
      tone: l4.critical_count > 0 ? "critical" : l4.high_count > 0 ? "warn" : "pass",
      badge:
        l4.critical_count > 0
          ? t("statusCritical")
          : l4.total_alerts > 0
            ? t("statusWarn")
            : t("statusPass"),
      badgeSev: l4.critical_count > 0 ? "CRITICAL" : l4.total_alerts > 0 ? "HIGH" : "VERIFIED",
      detail: `${l4.total_alerts} alert(s) · ${l4.triage_level}`,
    },
    {
      name: t("layer5Name"),
      tone: l5 ? "pass" : "warn",
      badge: l5 ? t("statusConfirmed") : t("statusLocked"),
      badgeSev: l5 ? "VERIFIED" : "HIGH",
      detail: l5 ? t("statusPass") : t("gateBannerTitle"),
    },
  ];

  const toneBg = (tone: string) =>
    tone === "critical"
      ? "border-red-300 bg-red-50/80 dark:border-red-500/40 dark:bg-red-500/15"
      : tone === "warn"
        ? "border-amber-300 bg-amber-50/80 dark:border-amber-500/40 dark:bg-amber-500/15"
        : "border-emerald-300 bg-emerald-50/80 dark:border-emerald-500/40 dark:bg-emerald-500/15";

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

      {/* 5-Layer Verification Matrix */}
      <div className="glass-card rounded-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-base font-bold">{t("matrixTitle")}</h3>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
              analysis.mode === "gemini_live"
                ? severityClasses("VERIFIED")
                : severityClasses("INFO")
            }`}
          >
            {analysis.mode === "gemini_live" ? t("modeLive") : t("modeDemo")}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {matrixLayers.map((layer) => (
            <div
              key={layer.name}
              className={`flex flex-col gap-1.5 rounded-xl border p-3 ${toneBg(layer.tone)}`}
            >
              <div className="text-xs font-bold">{layer.name}</div>
              <span
                className={`w-fit rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${severityClasses(
                  layer.badgeSev,
                )}`}
              >
                {layer.badge}
              </span>
              <div className="text-[11px] text-neutral-600 dark:text-neutral-300">
                {layer.detail}
              </div>
            </div>
          ))}
        </div>

        {(l3.summary || l3.discrepancies.length > 0 || l3.missing_critical_info.length > 0) && (
          <div className="surface-muted mt-3.5 rounded-xl p-3.5 text-sm">
            {l3.summary && <p className="font-semibold">{l3.summary}</p>}
            {(l3.discrepancies.length > 0 || l3.missing_critical_info.length > 0) && (
              <div className="mt-2.5 grid grid-cols-1 gap-3 md:grid-cols-2">
                {l3.discrepancies.length > 0 && (
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                      {t("auditorDiscrepancies")}
                    </div>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                      {l3.discrepancies.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {l3.missing_critical_info.length > 0 && (
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
                      {t("auditorMissing")}
                    </div>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                      {l3.missing_critical_info.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Layer 4 Deterministic Safety Preview */}
      <div className="glass-card rounded-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-red-600 dark:text-red-400" />
            <h3 className="font-heading text-base font-bold">{t("safetyPreviewTitle")}</h3>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${severityClasses(
              l4.triage_level,
            )}`}
          >
            {allAlerts.length} · {l4.triage_level}
          </span>
        </div>

        {allAlerts.length === 0 ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{t("noSafetyIssues")}</p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {allAlerts.map((alert, i) => (
              <AlertCard key={i} alert={alert} actionLabel={t("immediateActionLabel")} />
            ))}
          </div>
        )}
      </div>

      {/* Patient & Chief Complaint */}
      <div className="glass-card rounded-card p-5">
        <div className="mb-3">
          <h3 className="font-heading text-base font-bold">{t("reviewTitle")}</h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">{t("reviewHint")}</p>
        </div>

        <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-500">
          {t("patientInfoTitle")}
        </h4>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
          {[
            { label: t("fieldPatientName"), val: extracted.patient_name || t("notProvided") },
            { label: t("fieldAgeSex"), val: extracted.age_sex || t("notProvided") },
            { label: t("fieldBloodGroup"), val: extracted.blood_group || t("notProvided") },
            {
              label: t("fieldEmergencyContact"),
              val: extracted.emergency_contact || t("notProvided"),
            },
          ].map((f) => (
            <div key={f.label} className="surface-muted rounded-xl p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                {f.label}
              </div>
              <div className="mt-0.5 text-sm font-semibold">{f.val}</div>
            </div>
          ))}
        </div>

        <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
            {t("fieldChiefComplaint")}
          </div>
          <div className="mt-0.5 mb-2 text-sm font-semibold">
            {extracted.chief_complaint || t("notProvided")}
          </div>
          {extracted.chief_complaint && (
            <QuotePill
              quote={extracted.chief_complaint_quote}
              label={t("sourceQuoteLabel")}
              ungroundedLabel={t("ungroundedBadge")}
            />
          )}
        </div>
      </div>

      {/* Review cards: two independent stacking columns, so a short card never leaves a gap.
          On mobile the columns dissolve (display: contents) and order-* keeps the reading order:
          Medications, Allergies, Vitals, Symptoms & Conditions. */}
      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start">
        <div className="contents md:flex md:min-w-0 md:flex-col md:gap-4">
          {/* Medications */}
          <div className="glass-card rounded-card p-5 order-1 md:order-none">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="font-heading text-base font-bold">{t("medicationsTitle")}</h3>
              <button
                type="button"
                onClick={() =>
                  onExtractedChange({
                    ...extracted,
                    medications: [
                      ...extracted.medications,
                      {
                        name: "",
                        generic_name: "",
                        dose: "",
                        frequency: "",
                        source_quote: "User-added during verification review",
                      },
                    ],
                  })
                }
                className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-black/15 bg-white/75 px-3 py-1 text-xs font-semibold hover:bg-black/5 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10"
              >
                <Plus className="h-3.5 w-3.5" />
                {t("addMedicationBtn")}
              </button>
            </div>

            {extracted.medications.length === 0 ? (
              <p className="text-xs text-neutral-500">{t("noneExtracted")}</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {extracted.medications.map((med, idx) => (
                  <div key={idx} className="surface-muted flex flex-col gap-2 rounded-xl p-3">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,0.85fr)_minmax(0,0.85fr)_auto]">
                      <input
                        type="text"
                        value={med.name}
                        placeholder={t("medNamePlaceholder")}
                        aria-label={t("medNamePlaceholder")}
                        onChange={(e) => {
                          const next = [...extracted.medications];
                          next[idx] = { ...med, name: e.target.value, generic_name: "" };
                          onExtractedChange({ ...extracted, medications: next });
                        }}
                        className="w-full min-w-0 rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-white/15 dark:bg-neutral-950/60"
                      />
                      <input
                        type="text"
                        value={med.dose}
                        placeholder={t("medDosePlaceholder")}
                        aria-label={t("medDosePlaceholder")}
                        onChange={(e) => {
                          const next = [...extracted.medications];
                          next[idx] = { ...med, dose: e.target.value };
                          onExtractedChange({ ...extracted, medications: next });
                        }}
                        className="w-full min-w-0 rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs dark:border-white/15 dark:bg-neutral-950/60"
                      />
                      <input
                        type="text"
                        value={med.frequency}
                        placeholder={t("medFreqPlaceholder")}
                        aria-label={t("medFreqPlaceholder")}
                        onChange={(e) => {
                          const next = [...extracted.medications];
                          next[idx] = { ...med, frequency: e.target.value };
                          onExtractedChange({ ...extracted, medications: next });
                        }}
                        className="w-full min-w-0 rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs dark:border-white/15 dark:bg-neutral-950/60"
                      />
                      <button
                        type="button"
                        aria-label={`${t("removeItem")}: ${med.name || `#${idx + 1}`}`}
                        title={`${t("removeItem")}: ${med.name || `#${idx + 1}`}`}
                        onClick={() => {
                          const next = extracted.medications.filter((_, i) => i !== idx);
                          onExtractedChange({ ...extracted, medications: next });
                        }}
                        className="inline-flex h-8 items-center justify-center rounded-lg border border-black/10 px-2 text-xs text-neutral-600 hover:bg-red-50 hover:text-red-700 dark:border-white/10 dark:text-neutral-300 dark:hover:bg-red-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <QuotePill
                      quote={med.source_quote}
                      label={t("sourceQuoteLabel")}
                      ungroundedLabel={t("ungroundedBadge")}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-card rounded-card p-5 order-3 md:order-none">
            <h3 className="mb-3 font-heading text-base font-bold">{t("vitalsLabsTitle")}</h3>
            {extracted.vitals_and_labs.length === 0 ? (
              <p className="text-xs text-neutral-500">{t("noneExtracted")}</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {extracted.vitals_and_labs.map((vt, i) => (
                  <div key={i} className="surface-muted flex flex-col gap-1.5 rounded-xl p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-sm">
                        {vt.name}: {vt.value} {vt.unit}
                      </strong>
                      {vt.flag && (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${severityClasses(
                            vt.flag,
                          )}`}
                        >
                          {vt.flag}
                        </span>
                      )}
                    </div>
                    <QuotePill
                      quote={vt.source_quote}
                      label={t("sourceQuoteLabel")}
                      ungroundedLabel={t("ungroundedBadge")}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
        <div className="contents md:flex md:min-w-0 md:flex-col md:gap-4">
          {/* Allergies */}
          <div className="glass-card rounded-card p-5 order-2 md:order-none">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="font-heading text-base font-bold">{t("allergiesTitle")}</h3>
              <button
                type="button"
                onClick={() =>
                  onExtractedChange({
                    ...extracted,
                    allergies: [
                      ...extracted.allergies,
                      {
                        substance: "",
                        reaction: "",
                        severity: "HIGH",
                        source_quote: "User-added during verification review",
                      },
                    ],
                  })
                }
                className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-black/15 bg-white/75 px-3 py-1 text-xs font-semibold hover:bg-black/5 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10"
              >
                <Plus className="h-3.5 w-3.5" />
                {t("addAllergyBtn")}
              </button>
            </div>

            {extracted.allergies.length === 0 ? (
              <p className="text-xs text-neutral-500">{t("noneExtracted")}</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {extracted.allergies.map((al, idx) => (
                  <div key={idx} className="surface-muted flex flex-col gap-2 rounded-xl p-3">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_auto]">
                      <input
                        type="text"
                        value={al.substance}
                        placeholder={t("allergyNamePlaceholder")}
                        aria-label={t("allergyNamePlaceholder")}
                        onChange={(e) => {
                          const next = [...extracted.allergies];
                          next[idx] = { ...al, substance: e.target.value };
                          onExtractedChange({ ...extracted, allergies: next });
                        }}
                        className="w-full min-w-0 rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-white/15 dark:bg-neutral-950/60"
                      />
                      <input
                        type="text"
                        value={al.reaction}
                        placeholder={t("allergyReactionPlaceholder")}
                        aria-label={t("allergyReactionPlaceholder")}
                        onChange={(e) => {
                          const next = [...extracted.allergies];
                          next[idx] = { ...al, reaction: e.target.value };
                          onExtractedChange({ ...extracted, allergies: next });
                        }}
                        className="w-full min-w-0 rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs dark:border-white/15 dark:bg-neutral-950/60"
                      />
                      <button
                        type="button"
                        aria-label={`${t("removeItem")}: ${al.substance || `#${idx + 1}`}`}
                        title={`${t("removeItem")}: ${al.substance || `#${idx + 1}`}`}
                        onClick={() => {
                          const next = extracted.allergies.filter((_, i) => i !== idx);
                          onExtractedChange({ ...extracted, allergies: next });
                        }}
                        className="inline-flex h-8 items-center justify-center rounded-lg border border-black/10 px-2 text-xs text-neutral-600 hover:bg-red-50 hover:text-red-700 dark:border-white/10 dark:text-neutral-300 dark:hover:bg-red-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <QuotePill
                      quote={al.source_quote}
                      label={t("sourceQuoteLabel")}
                      ungroundedLabel={t("ungroundedBadge")}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="glass-card rounded-card p-5 order-4 md:order-none">
            <h3 className="mb-3 font-heading text-base font-bold">{t("symptomsTitle")}</h3>
            {extracted.symptoms.length === 0 ? (
              <p className="text-xs text-neutral-500">{t("noneExtracted")}</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {extracted.symptoms.map((s, i) => (
                  <div key={i} className="surface-muted flex flex-col gap-1.5 rounded-xl p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-sm">
                        {s.description}
                        {s.onset ? ` (${s.onset})` : ""}
                      </strong>
                      {s.severity && (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${severityClasses(
                            s.severity,
                          )}`}
                        >
                          {s.severity}
                        </span>
                      )}
                    </div>
                    <QuotePill
                      quote={s.source_quote}
                      label={t("sourceQuoteLabel")}
                      ungroundedLabel={t("ungroundedBadge")}
                    />
                  </div>
                ))}
              </div>
            )}

            <h3 className="mt-5 mb-3 font-heading text-base font-bold">{t("conditionsTitle")}</h3>
            {extracted.conditions.length === 0 ? (
              <p className="text-xs text-neutral-500">{t("noneExtracted")}</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {extracted.conditions.map((c, i) => (
                  <div key={i} className="surface-muted flex flex-col gap-1.5 rounded-xl p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-sm">{c.name}</strong>
                      {c.status && (
                        <span className="rounded-full border border-black/10 bg-black/5 px-2 py-0.5 text-[10px] font-bold uppercase dark:border-white/10 dark:bg-white/10">
                          {c.status}
                        </span>
                      )}
                    </div>
                    <QuotePill
                      quote={c.source_quote}
                      label={t("sourceQuoteLabel")}
                      ungroundedLabel={t("ungroundedBadge")}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mandatory Layer 5 Human Confirmation Gate */}
      <div
        role="region"
        aria-labelledby="gate-title"
        className="rounded-card border-2 border-amber-400/70 bg-amber-50/85 p-5 shadow-sm backdrop-blur-md dark:border-amber-500/40 dark:bg-amber-500/15"
      >
        <div className="mb-3.5 flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-600 text-white">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 id="gate-title" className="font-heading text-base font-bold">
              {t("gateBannerTitle")}
            </h3>
            <p className="text-xs text-neutral-700 dark:text-neutral-200">{t("gateBannerDesc")}</p>
          </div>
        </div>

        <label
          htmlFor="confirm-checkbox"
          className="flex cursor-pointer items-start gap-3 rounded-xl border border-black/15 bg-white/90 p-3.5 text-sm font-semibold dark:border-white/15 dark:bg-neutral-950/60"
        >
          <input
            id="confirm-checkbox"
            type="checkbox"
            checked={userChecked}
            onChange={(e) => onUserCheckedChange(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-700"
          />
          <span>{t("gateCheckboxLabel")}</span>
        </label>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] items-center rounded-full border border-black/15 bg-white/80 px-4 py-2 text-sm font-semibold hover:bg-black/5 active:scale-95 dark:border-white/15 dark:bg-white/10"
          >
            {t("backToIntakeBtn")}
          </button>

          <button
            type="button"
            disabled={!userChecked || isConfirming}
            onClick={onConfirm}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-neutral-900 px-6 py-2 text-sm font-semibold text-white shadow-md transition-all hover:bg-neutral-800 active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-white dark:text-neutral-950"
          >
            {userChecked ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 dark:text-emerald-600" />
            ) : (
              <AlertTriangle className="h-4 w-4" />
            )}
            {isConfirming ? t("confirmingBtn") : t("confirmBtn")}
          </button>
        </div>
      </div>
    </section>
  );
}
