"use client";

import React, { useState } from "react";
import { CheckCircle2, ClipboardCheck, Printer, QrCode, RotateCcw, ShieldAlert } from "lucide-react";
import { translate, type TranslationKey } from "@/lib/i18n";
import { alertsOf, triageOf } from "@/lib/outputs";
import type { ChecklistItem, ConfirmResponse, ExtractedMedicalData, SupportedLanguage } from "@/lib/types";
import { AlertsPanel } from "./outputs/AlertsPanel";
import { ChecklistPanel } from "./outputs/ChecklistPanel";
import { HandoffPanel } from "./outputs/HandoffPanel";
import { OutputTabs, TabPanel, type TabSpec } from "./outputs/OutputTabs";
import { QrCardPanel } from "./outputs/QrCardPanel";
import { DANGER_PILL } from "./ui/styles";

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

const ICON = "h-3.5 w-3.5";

/** Step 3: the verified outputs, unlocked only after human confirmation. */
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
  const t = (key: TranslationKey, params?: Record<string, string | number>) => translate(lang, key, params);
  const [activeTab, setActiveTab] = useState<OutputTab>("alerts");

  const tabs: TabSpec<OutputTab>[] = [
    { id: "alerts", label: t("tabAlerts"), icon: <ShieldAlert className={ICON} aria-hidden="true" /> },
    { id: "handoff", label: t("tabHandoff"), icon: <Printer className={ICON} aria-hidden="true" /> },
    { id: "checklist", label: t("tabChecklist"), icon: <ClipboardCheck className={ICON} aria-hidden="true" /> },
    { id: "qr", label: t("tabQrCard"), icon: <QrCode className={ICON} aria-hidden="true" /> },
  ];

  return (
    <section className="page-enter flex flex-col gap-5" aria-labelledby="step3-heading">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-emerald-400/50 bg-emerald-50/90 p-4 backdrop-blur-md dark:border-emerald-500/40 dark:bg-emerald-500/15">
        <div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <h2 id="step3-heading" className="font-heading text-lg font-bold text-emerald-900 dark:text-emerald-200">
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
            <Printer className={ICON} aria-hidden="true" />
            {t("printBtn")}
          </button>
          <button type="button" onClick={onWipeMemory} className={DANGER_PILL}>
            <RotateCcw className={ICON} aria-hidden="true" />
            {t("wipeBtn")}
          </button>
        </div>
      </div>

      <OutputTabs tabs={tabs} active={activeTab} onSelect={setActiveTab} label={t("outputsTabsLabel")} />

      <TabPanel id="alerts" active={activeTab === "alerts"}>
        <AlertsPanel alerts={alertsOf(confirmed)} triage={triageOf(confirmed)} t={t} />
      </TabPanel>
      <TabPanel id="handoff" active={activeTab === "handoff"}>
        <HandoffPanel sbar={confirmed.er_handoff_summary} onCopy={onCopySummary} t={t} />
      </TabPanel>
      <TabPanel id="checklist" active={activeTab === "checklist"}>
        <ChecklistPanel items={checklist} onToggle={onToggleChecklist} t={t} />
      </TabPanel>
      <TabPanel id="qr" active={activeTab === "qr"}>
        <QrCardPanel confirmed={confirmed} extracted={extracted} t={t} />
      </TabPanel>
    </section>
  );
}
