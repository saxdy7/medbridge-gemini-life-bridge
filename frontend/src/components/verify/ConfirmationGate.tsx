"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Lock } from "lucide-react";
import type { Translate } from "@/lib/verification";

interface ConfirmationGateProps {
  userChecked: boolean;
  isConfirming: boolean;
  onUserCheckedChange: (checked: boolean) => void;
  onConfirm: () => void;
  onBack: () => void;
  t: Translate;
}

/** Layer 5: nothing is unlocked until a human ticks the box and confirms. */
export function ConfirmationGate({
  userChecked,
  isConfirming,
  onUserCheckedChange,
  onConfirm,
  onBack,
  t,
}: ConfirmationGateProps) {
  return (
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
            <CheckCircle2 className="h-4 w-4 text-emerald-400 dark:text-emerald-600" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          )}
          {isConfirming ? t("confirmingBtn") : t("confirmBtn")}
        </button>
      </div>
    </div>
  );
}
