"use client";

import React from "react";
import { Plus, Trash2 } from "lucide-react";
import { removeAt, updateAt, type Translate } from "@/lib/verification";
import { QuotePill } from "./badges";

/** One editable text column of a row. `patch` lets an edit clear derived fields too. */
export interface FieldSpec<T> {
  key: keyof T & string;
  placeholder: string;
  emphasis?: boolean;
  patch?: (value: string) => Partial<T>;
}

interface EditableListProps<T extends { source_quote: string }> {
  title: string;
  addLabel: string;
  items: T[];
  fields: FieldSpec<T>[];
  /** Tailwind grid template for the inputs plus the remove button. */
  gridClass: string;
  /** Human label of a row, used in the remove button's accessible name. */
  labelOf: (item: T) => string;
  /** A blank row for "Add". */
  blank: () => T;
  onChange: (items: T[]) => void;
  className?: string;
  t: Translate;
}

const INPUT_CLASS =
  "w-full min-w-0 rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs dark:border-white/15 dark:bg-neutral-950/60";

/** A card of rows the reviewer can correct, add to or remove from before confirming. */
export function EditableList<T extends { source_quote: string }>({
  title,
  addLabel,
  items,
  fields,
  gridClass,
  labelOf,
  blank,
  onChange,
  className = "",
  t,
}: EditableListProps<T>) {
  return (
    <div className={`glass-card rounded-card p-5 ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="font-heading text-base font-bold">{title}</h3>
        <button
          type="button"
          onClick={() => onChange([...items, blank()])}
          className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-black/15 bg-white/75 px-3 py-1 text-xs font-semibold hover:bg-black/5 dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {addLabel}
        </button>
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-neutral-500">{t("noneExtracted")}</p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {items.map((item, idx) => {
            const removeLabel = `${t("removeItem")}: ${labelOf(item) || `#${idx + 1}`}`;
            return (
              <div key={idx} className="surface-muted flex flex-col gap-2 rounded-xl p-3">
                <div className={`grid grid-cols-1 gap-2 ${gridClass}`}>
                  {fields.map((field) => (
                    <input
                      key={field.key}
                      type="text"
                      value={String(item[field.key] ?? "")}
                      placeholder={field.placeholder}
                      aria-label={field.placeholder}
                      onChange={(e) => {
                        const value = e.target.value;
                        const patch = field.patch ? field.patch(value) : ({ [field.key]: value } as Partial<T>);
                        onChange(updateAt(items, idx, patch));
                      }}
                      className={`${INPUT_CLASS} ${field.emphasis ? "font-medium" : ""}`}
                    />
                  ))}
                  <button
                    type="button"
                    aria-label={removeLabel}
                    title={removeLabel}
                    onClick={() => onChange(removeAt(items, idx))}
                    className="inline-flex h-8 items-center justify-center rounded-lg border border-black/10 px-2 text-xs text-neutral-600 hover:bg-red-50 hover:text-red-700 dark:border-white/10 dark:text-neutral-300 dark:hover:bg-red-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <QuotePill quote={item.source_quote} label={t("sourceQuoteLabel")} ungroundedLabel={t("ungroundedBadge")} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
