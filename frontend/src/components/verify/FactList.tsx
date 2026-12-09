"use client";

import React from "react";
import type { Translate } from "@/lib/verification";
import { QuotePill } from "./badges";

interface FactListProps<T extends { source_quote: string }> {
  title: string;
  items: T[];
  /** The row's headline and optional badge. */
  renderHead: (item: T) => React.ReactNode;
  className?: string;
  t: Translate;
}

/** Read-only extracted facts (vitals, symptoms, conditions), each with its source quote. */
export function FactList<T extends { source_quote: string }>({
  title,
  items,
  renderHead,
  className = "",
  t,
}: FactListProps<T>) {
  return (
    <div className={className}>
      <h3 className="mb-3 font-heading text-base font-bold">{title}</h3>
      {items.length === 0 ? (
        <p className="text-xs text-neutral-500">{t("noneExtracted")}</p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {items.map((item, i) => (
            <div key={i} className="surface-muted flex flex-col gap-1.5 rounded-xl p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">{renderHead(item)}</div>
              <QuotePill quote={item.source_quote} label={t("sourceQuoteLabel")} ungroundedLabel={t("ungroundedBadge")} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
