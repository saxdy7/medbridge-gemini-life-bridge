"use client";

import React from "react";
import type { Translate } from "@/lib/verification";
import type { ChecklistItem } from "@/lib/types";
import { CARD_TITLE } from "../ui/styles";

interface ChecklistPanelProps {
  items: ChecklistItem[];
  onToggle: (id: string) => void;
  t: Translate;
}

/** Medication and allergy checklist the care team ticks off, with each item's source quote. */
export function ChecklistPanel({ items, onToggle, t }: ChecklistPanelProps) {
  const done = items.filter((i) => i.checked).length;
  return (
    <>
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className={CARD_TITLE}>{t("tabChecklist")}</h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">{t("checklistHint")}</p>
        </div>
        <span
          role="status"
          className="rounded-full border border-emerald-400/50 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-300"
        >
          {t("checklistProgress", { done, total: items.length })}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-neutral-500">{t("noneExtracted")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <li key={item.id}>
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                  item.checked
                    ? "border-emerald-400/50 bg-emerald-500/10"
                    : "surface-muted hover:bg-black/[0.03] dark:hover:bg-white/[0.06]"
                }`}
              >
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={() => onToggle(item.id)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-700"
                />
                <div className="flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`text-sm font-bold ${item.checked ? "text-neutral-500 line-through" : ""}`}>
                      {item.item}
                    </span>
                    <span className="rounded-full border border-black/10 bg-black/5 px-2 py-0.5 text-[10px] font-bold uppercase dark:border-white/10 dark:bg-white/10">
                      {item.priority}
                    </span>
                  </div>
                  {item.detail && <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-300">{item.detail}</p>}
                  {item.source_quote && (
                    <p className="mt-1 text-[11px] text-neutral-500">
                      <strong className="text-emerald-700 dark:text-emerald-400">{t("sourceQuoteLabel")}:</strong> “
                      {item.source_quote}”
                    </p>
                  )}
                </div>
              </label>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
