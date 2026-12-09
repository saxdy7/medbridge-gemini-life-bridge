"use client";

import { FolderClock, X } from "lucide-react";
import type { RecentCase } from "@/lib/cases";
import { translate } from "@/lib/i18n";
import type { SupportedLanguage, TriageLevel } from "@/lib/types";

interface RecentCasesProps {
  lang: SupportedLanguage;
  cases: RecentCase[];
  onOpen: (caseId: string) => void;
  onForget: (caseId: string) => void;
}

const TRIAGE_DOT: Record<TriageLevel, string> = {
  RED_IMMEDIATE: "bg-red-600",
  ORANGE_URGENT: "bg-orange-500",
  YELLOW_DELAYED: "bg-amber-400",
  GREEN_STANDARD: "bg-emerald-500",
};

/** Links to handoffs this browser saved (no account; only ids and delete tokens are kept locally). */
export function RecentCases({ lang, cases, onOpen, onForget }: RecentCasesProps) {
  const t = (key: Parameters<typeof translate>[1]) => translate(lang, key);
  if (cases.length === 0) return null;

  return (
    <section aria-labelledby="recent-cases-title" className="glass-card rounded-card p-5">
      <div className="mb-3 flex items-start gap-2.5">
        <FolderClock className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" aria-hidden="true" />
        <div>
          <h3 id="recent-cases-title" className="font-heading text-base font-bold">
            {t("recentCasesTitle")}
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">{t("recentCasesHint")}</p>
        </div>
      </div>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {cases.map((c) => (
          <li key={c.caseId} className="surface-muted flex items-center gap-2 rounded-xl p-2 pl-3">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${TRIAGE_DOT[c.triage] ?? "bg-slate-400"}`} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{c.title}</span>
              <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
                {new Date(c.savedAt).toLocaleString(lang === "en" ? "en-IN" : `${lang}-IN`, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </span>
            </span>
            <button
              type="button"
              onClick={() => onOpen(c.caseId)}
              className="min-h-[36px] rounded-full bg-neutral-900 px-3.5 text-xs font-semibold text-white transition-transform hover:bg-neutral-800 active:scale-95 dark:bg-white dark:text-neutral-950"
            >
              {t("openCaseBtn")}
            </button>
            <button
              type="button"
              onClick={() => onForget(c.caseId)}
              aria-label={`${t("forgetCaseBtn")}: ${c.title}`}
              title={t("forgetCaseBtn")}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-neutral-500 transition-colors hover:bg-black/5 hover:text-neutral-900 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
