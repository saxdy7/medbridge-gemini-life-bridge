"use client";

import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";

export type BannerTone = "error" | "success" | "info";

export interface Banner {
  text: string;
  tone: BannerTone;
}

const TONE_CLASSES: Record<BannerTone, string> = {
  error: "border-red-300 bg-red-50/90 text-red-800 dark:border-red-500/40 dark:bg-red-500/20 dark:text-red-200",
  success:
    "border-emerald-300 bg-emerald-50/90 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-200",
  info: "border-blue-300 bg-blue-50/90 text-blue-800 dark:border-blue-500/40 dark:bg-blue-500/20 dark:text-blue-200",
};

interface StatusBannerProps {
  banner: Banner;
  dismissLabel: string;
  onDismiss: () => void;
}

/** Assertive alert for errors and confirmations; scrolls into view (instantly under reduced motion). */
export function StatusBanner({ banner, dismissLabel, onDismiss }: StatusBannerProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ref.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  }, [banner]);

  return (
    <div
      ref={ref}
      role="alert"
      aria-live="assertive"
      className={`no-print mb-4 flex scroll-mt-32 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold ${TONE_CLASSES[banner.tone]}`}
    >
      <span>{banner.text}</span>
      <button
        type="button"
        aria-label={dismissLabel}
        onClick={onDismiss}
        className="rounded-full p-1 hover:bg-black/10 dark:hover:bg-white/10"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
