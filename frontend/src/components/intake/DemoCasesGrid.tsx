"use client";

import React from "react";
import { ArrowRight } from "lucide-react";
import type { TranslationKey } from "@/lib/i18n";
import type { DemoCaseItem } from "@/lib/types";
import { CARD_TITLE } from "../ui/styles";

const DEMO_TINTS = ["tint-sky", "tint-coral", "tint-lime"] as const;

interface DemoCasesGridProps {
  demoCases: DemoCaseItem[];
  demoLoading: boolean;
  isAnalyzing: boolean;
  onRunDemo: (demo: DemoCaseItem) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

/** One-click multilingual clinical demo scenarios rendered as Cognify tint tiles. */
export function DemoCasesGrid({
  demoCases,
  demoLoading,
  isAnalyzing,
  onRunDemo,
  t,
}: DemoCasesGridProps) {
  return (
    <div className="glass-card rounded-card p-5">
      <div className="mb-3">
        <h3 className={CARD_TITLE}>{t("demoSectionTitle")}</h3>
        <p className="text-xs text-neutral-600 dark:text-neutral-400">{t("demoSectionHint")}</p>
      </div>

      {demoLoading ? (
        <p className="text-sm text-neutral-500">{t("demoLoading")}</p>
      ) : demoCases.length === 0 ? (
        <p className="text-sm text-neutral-500">{t("demoUnavailable")}</p>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {demoCases.map((c, idx) => (
            <button
              key={c.id}
              type="button"
              disabled={isAnalyzing}
              onClick={() => onRunDemo(c)}
              className={`${DEMO_TINTS[idx % DEMO_TINTS.length]} group flex flex-col justify-between gap-3 rounded-2xl border border-black/5 p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.985] disabled:opacity-60 dark:border-white/10`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-neutral-900 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white dark:bg-white dark:text-neutral-950">
                  {c.language.toUpperCase()}
                </span>
                {c.input_type && (
                  <span className="rounded-full bg-black/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider dark:bg-white/15">
                    {c.input_type}
                  </span>
                )}
              </div>

              <div>
                <div className="font-heading text-base font-bold leading-snug">{c.title}</div>
                <p className="mt-1 text-xs opacity-85">{c.subtitle}</p>
              </div>

              <span className="inline-flex items-center gap-1 text-xs font-bold">
                {t("demoRunBtn")}
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
