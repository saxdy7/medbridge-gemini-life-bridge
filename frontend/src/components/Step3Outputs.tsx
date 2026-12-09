"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  PhoneCall,
  Printer,
  QrCode,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { translate } from "@/lib/i18n";
import type {
  ChecklistItem,
  ConfirmResponse,
  ExtractedMedicalData,
  SupportedLanguage,
} from "@/lib/types";
import { AlertCard } from "./verify/badges";

interface Step3OutputsProps {
  lang: SupportedLanguage;
  confirmed: ConfirmResponse;
  extracted: ExtractedMedicalData | null;
  checklist: ChecklistItem[];
  onToggleChecklist: (id: string) => void;
  onCopySummary: () => void;
  onWipeMemory: () => void;
  /** True when the user chose to save this handoff, so the zero-storage notice no longer applies. */
  isSaved?: boolean;
}

type OutputTab = "alerts" | "handoff" | "checklist" | "qr";

function formatFieldVal(val: unknown, fallback: string): string {
  if (Array.isArray(val)) return val.length ? val.join(", ") : fallback;
  if (typeof val === "string" && val.trim()) return val;
  return fallback;
}

export function Step3Outputs({
  lang,
  confirmed,
  extracted,
  checklist,
  onToggleChecklist,
  onCopySummary,
  onWipeMemory,
  isSaved = false,
}: Step3OutputsProps) {
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
    translate(lang, key, params);

  const [activeTab, setActiveTab] = useState<OutputTab>("alerts");

  const triage =
    confirmed.er_handoff_summary.triage_level ||
    confirmed.safety_recheck?.triage_level ||
    "GREEN_STANDARD";

  const combinedAlerts =
    confirmed.red_flag_alerts.length > 0
      ? confirmed.red_flag_alerts
      : [
          ...(confirmed.safety_recheck?.red_flags || []),
          ...(confirmed.safety_recheck?.allergy_conflicts || []),
          ...(confirmed.safety_recheck?.drug_interactions || []),
        ];

  const doneCount = checklist.filter((i) => i.checked).length;
  const qr = confirmed.qr_health_card;
  const fields = qr?.card_fields || {};

  const downloadQrSvg = () => {
    if (!qr?.qr_svg_data_uri) return;
    const a = document.createElement("a");
    a.href = qr.qr_svg_data_uri;
    a.download = "medbridge-emergency-qr-card.svg";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const tabs: { id: OutputTab; label: string; icon: React.ReactNode }[] = [
    { id: "alerts", label: t("tabAlerts"), icon: <ShieldAlert className="h-3.5 w-3.5" /> },
    { id: "handoff", label: t("tabHandoff"), icon: <Printer className="h-3.5 w-3.5" /> },
    {
      id: "checklist",
      label: t("tabChecklist"),
      icon: <ClipboardCheck className="h-3.5 w-3.5" />,
    },
    { id: "qr", label: t("tabQrCard"), icon: <QrCode className="h-3.5 w-3.5" /> },
  ];

  return (
    <section className="page-enter flex flex-col gap-5" aria-labelledby="step3-heading">
      {/* Verified Header Banner with localized stateless notice */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-emerald-400/50 bg-emerald-50/90 p-4 backdrop-blur-md dark:border-emerald-500/40 dark:bg-emerald-500/15">
        <div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
            <h2
              id="step3-heading"
              className="font-heading text-lg font-bold text-emerald-900 dark:text-emerald-200"
            >
              {t("verifiedBannerTitle")}
            </h2>
          </div>
          <p className="mt-1 text-xs text-neutral-700 dark:text-neutral-200">
            <span>{t("verifiedAtLabel")} </span>
            <strong>{confirmed.confirmed_at_utc}</strong>
            {!isSaved && <span className="ml-2">· {t("statelessNotice")}</span>}
          </p>
        </div>

        <div className="no-print flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-neutral-900 px-4 py-1.5 text-xs font-semibold text-white transition-transform hover:bg-neutral-800 active:scale-95 dark:bg-white dark:text-neutral-950"
          >
            <Printer className="h-3.5 w-3.5" />
            {t("printBtn")}
          </button>
          <button
            type="button"
            onClick={onWipeMemory}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-red-700 px-4 py-1.5 text-xs font-semibold text-white transition-transform hover:bg-red-800 active:scale-95"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t("wipeBtn")}
          </button>
        </div>
      </div>

      {/* Cognify Floating Pill Output Tabs */}
      <div
        role="tablist"
        aria-label="Verified clinical outputs"
        className="no-print glass-card inline-flex w-fit max-w-full flex-wrap gap-1 rounded-full p-1.5"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold transition-all active:scale-95 ${
                active
                  ? "bg-neutral-900 text-white shadow-md dark:bg-white dark:text-neutral-950"
                  : "text-neutral-600 hover:bg-black/5 hover:text-neutral-950 dark:text-neutral-300 dark:hover:bg-white/10 dark:hover:text-white"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Panel 1: Red-Flag Alerts */}
      <div
        role="tabpanel"
        className={`glass-card print-block rounded-card p-5 ${activeTab === "alerts" ? "block" : "hidden"}`}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-700 p-4 text-white">
          <div className="flex items-start gap-3">
            <PhoneCall className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <h3 className="font-heading text-base font-bold">{t("emergencyCalloutTitle")}</h3>
              <p className="text-xs opacity-95">{t("emergencyCalloutDesc")}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white px-3 py-1 text-xs font-bold uppercase tracking-wider text-red-800">
              {t("triageLevelLabel")}: {triage}
            </span>
            <a
              href="tel:112"
              className="no-print inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-red-800 shadow-sm transition-transform hover:scale-[1.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-95"
            >
              <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
              {t("callEmergencyBtn")}
            </a>
            <a
              href="tel:108"
              className="no-print inline-flex min-h-[36px] items-center rounded-full border border-white/70 px-3.5 py-1.5 text-xs font-bold text-white transition-transform hover:scale-[1.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-95"
              aria-label={t("callAmbulanceLabel")}
            >
              108
            </a>
          </div>
        </div>

        {combinedAlerts.length === 0 ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-300">{t("noRedFlagsAction")}</p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {combinedAlerts.map((a, i) => (
              <AlertCard key={i} alert={a} actionLabel={t("immediateActionLabel")} />
            ))}
          </div>
        )}
      </div>

      {/* Panel 2: ER Handoff Summary (SBAR) */}
      <div
        role="tabpanel"
        className={`glass-card print-block rounded-card p-5 ${activeTab === "handoff" ? "block" : "hidden"}`}
      >
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-base font-bold">{t("tabHandoff")}</h3>
          <div className="no-print flex gap-2">
            <button
              type="button"
              onClick={onCopySummary}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-black/15 bg-white/80 px-3.5 py-1 text-xs font-semibold hover:bg-black/5 active:scale-95 dark:border-white/15 dark:bg-white/10"
            >
              <Copy className="h-3.5 w-3.5" />
              {t("copySummaryBtn")}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-neutral-900 px-3.5 py-1 text-xs font-semibold text-white active:scale-95 dark:bg-white dark:text-neutral-950"
            >
              <Printer className="h-3.5 w-3.5" />
              {t("printBtn")}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {[
            { title: t("sbarSituation"), body: confirmed.er_handoff_summary.situation },
            { title: t("sbarBackground"), body: confirmed.er_handoff_summary.background },
            { title: t("sbarAssessment"), body: confirmed.er_handoff_summary.assessment },
            { title: t("sbarRecommendation"), body: confirmed.er_handoff_summary.recommendation },
          ].map((sec) => (
            <div key={sec.title} className="surface-muted rounded-xl p-4">
              <h4 className="mb-1.5 font-heading text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                {sec.title}
              </h4>
              <p className="whitespace-pre-line text-sm leading-relaxed">{sec.body}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Panel 3: Interactive Medication & Allergy Checklist */}
      <div
        role="tabpanel"
        className={`glass-card print-block rounded-card p-5 ${activeTab === "checklist" ? "block" : "hidden"}`}
      >
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-heading text-base font-bold">{t("tabChecklist")}</h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">{t("checklistHint")}</p>
          </div>
          <span className="rounded-full border border-emerald-400/50 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-300">
            {t("checklistProgress", { done: doneCount, total: checklist.length })}
          </span>
        </div>

        {checklist.length === 0 ? (
          <p className="text-sm text-neutral-500">{t("noneExtracted")}</p>
        ) : (
          <div className="flex flex-col gap-2">
            {checklist.map((item) => (
              <label
                key={item.id}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                  item.checked
                    ? "border-emerald-400/50 bg-emerald-500/10"
                    : "surface-muted hover:bg-black/[0.03] dark:hover:bg-white/[0.06]"
                }`}
              >
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={() => onToggleChecklist(item.id)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-700"
                />
                <div className="flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`text-sm font-bold ${
                        item.checked ? "text-neutral-500 line-through" : ""
                      }`}
                    >
                      {item.item}
                    </span>
                    <span className="rounded-full border border-black/10 bg-black/5 px-2 py-0.5 text-[10px] font-bold uppercase dark:border-white/10 dark:bg-white/10">
                      {item.priority}
                    </span>
                  </div>
                  {item.detail && (
                    <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-300">
                      {item.detail}
                    </p>
                  )}
                  {item.source_quote && (
                    <p className="mt-1 text-[11px] text-neutral-500">
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        {t("sourceQuoteLabel")}:
                      </strong>{" "}
                      “{item.source_quote}”
                    </p>
                  )}
                </div>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Panel 4: Wallet-Style QR Emergency Health Card */}
      <div
        role="tabpanel"
        className={`glass-card print-block rounded-card p-5 ${activeTab === "qr" ? "block" : "hidden"}`}
      >
        <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-base font-bold">{t("tabQrCard")}</h3>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={downloadQrSvg}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-black/15 bg-white/80 px-3.5 py-1 text-xs font-semibold hover:bg-black/5 active:scale-95 dark:border-white/15 dark:bg-white/10"
            >
              <Download className="h-3.5 w-3.5" />
              {t("downloadSvgBtn")}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-neutral-900 px-3.5 py-1 text-xs font-semibold text-white active:scale-95 dark:bg-white dark:text-neutral-950"
            >
              <Printer className="h-3.5 w-3.5" />
              {t("printCardBtn")}
            </button>
          </div>
        </div>

        <div className="mx-auto max-w-2xl overflow-hidden rounded-2xl border border-black/15 bg-white shadow-md dark:border-white/15 dark:bg-neutral-950">
          <div className="flex items-center justify-between gap-3 bg-neutral-900 px-5 py-4 text-white">
            <div>
              <div className="font-heading text-sm font-bold tracking-wider">
                {t("qrCardHeader")}
              </div>
              <div className="text-[11px] opacity-80">{t("qrCardVerified")}</div>
            </div>
            <span className="whitespace-nowrap rounded-full bg-red-700 px-3 py-1 text-xs font-bold text-white">
              {t("qrBloodGroup")}: {fields.blood_group || extracted?.blood_group || "Unknown"}
            </span>
          </div>

          <div className="grid grid-cols-1 items-start gap-5 p-5 sm:grid-cols-[185px_1fr]">
            <div className="mx-auto w-full max-w-[190px] rounded-xl border border-black/10 bg-white p-2.5 text-center">
              {qr?.qr_svg_data_uri && (
                // Inline SVG data URI generated server-side; next/image would add nothing for it.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qr.qr_svg_data_uri}
                  alt="QR Emergency Health Card Code"
                  className="block h-auto w-full"
                />
              )}
              <p className="mt-1.5 text-[11px] text-neutral-600">{t("qrCardScanHint")}</p>
            </div>

            <div className="flex flex-col divide-y divide-black/10 dark:divide-white/10">
              {[
                {
                  label: t("fieldPatientName"),
                  val:
                    [fields.patient_name, fields.age_sex].filter(Boolean).join(" · ") ||
                    t("notProvided"),
                },
                { label: t("qrAllergies"), val: formatFieldVal(fields.allergies, t("noneExtracted")) },
                {
                  label: t("qrMedications"),
                  val: formatFieldVal(fields.medications, t("noneExtracted")),
                },
                {
                  label: t("qrCriticalAlerts"),
                  val: formatFieldVal(fields.critical_alerts, t("noneExtracted")),
                },
                {
                  label: t("qrEmergencyContact"),
                  val: fields.emergency_contact || t("notProvided"),
                },
                {
                  label: t("verifiedAtLabel"),
                  val: fields.verified_at_utc || confirmed.confirmed_at_utc,
                },
              ].map((row) => (
                <div key={row.label} className="py-2 first:pt-0 last:pb-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    {row.label}
                  </div>
                  <div className="text-sm font-semibold">{row.val}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
