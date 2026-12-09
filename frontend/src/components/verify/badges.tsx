"use client";

import React from "react";
import { severityFamily } from "@/lib/verification";
import type { ClinicalAlert } from "@/lib/types";

const FAMILY_CLASSES = {
  red: "border-red-300 bg-red-50 text-red-800 dark:border-red-500/40 dark:bg-red-500/20 dark:text-red-200",
  amber: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-200",
  green:
    "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-200",
  blue: "border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-500/40 dark:bg-blue-500/20 dark:text-blue-200",
} as const;

/** Tailwind classes for a severity, triage level or flag badge. */
export function severityClasses(value: string): string {
  return FAMILY_CLASSES[severityFamily(value)];
}

/** Small uppercase pill for a severity / flag / status string. */
export function SeverityBadge({ value, className = "" }: { value: string; className?: string }) {
  return (
    <span
      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${severityClasses(value)} ${className}`}
    >
      {value}
    </span>
  );
}

/** The exact source text a fact was grounded on, or an amber "ungrounded" warning. */
export function QuotePill({ quote, label, ungroundedLabel }: { quote: string; label: string; ungroundedLabel: string }) {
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

/** One deterministic safety alert (red flag, allergy conflict or interaction). */
export function AlertCard({ alert, actionLabel }: { alert: ClinicalAlert; actionLabel: string }) {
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
        <SeverityBadge value={alert.severity} className="px-2.5 tracking-wider" />
      </div>
      {alert.message && <p className="text-xs text-neutral-700 dark:text-neutral-200">{alert.message}</p>}
      {alert.action && (
        <p className="mt-1.5 text-xs font-semibold">
          {actionLabel}: {alert.action}
        </p>
      )}
    </div>
  );
}
