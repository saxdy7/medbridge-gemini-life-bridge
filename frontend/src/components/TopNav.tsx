"use client";

import React from "react";
import { Lock, Moon, ShieldCheck, Sun } from "lucide-react";
import { LANGUAGE_OPTIONS, translate } from "@/lib/i18n";
import type { HealthResponse, SupportedLanguage } from "@/lib/types";

interface TopNavProps {
  lang: SupportedLanguage;
  onLangChange: (lang: SupportedLanguage) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  health: HealthResponse | null;
  healthError: boolean;
  currentStep: 1 | 2 | 3;
  hasAnalysis: boolean;
  hasConfirmed: boolean;
  onStepChange: (step: 1 | 2 | 3) => void;
}


export function TopNav({
  lang,
  onLangChange,
  isDark,
  onToggleTheme,
  health,
  healthError,
  currentStep,
  hasAnalysis,
  hasConfirmed,
  onStepChange,
}: TopNavProps) {
  const t = (key: Parameters<typeof translate>[1]) => translate(lang, key);

  const healthDotClass = healthError
    ? "bg-red-500"
    : health?.gemini_configured
      ? "bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.25)]"
      : health
        ? "bg-amber-500"
        : "bg-slate-400";

  const healthLabel = healthError
    ? t("healthUnavailable")
    : health?.gemini_configured
      ? t("healthGeminiLive")
      : health
        ? t("healthDemoReady")
        : t("healthChecking");

  return (
    <>
      <header className="no-print sticky top-0 z-50 border-b border-black/[0.06] bg-white/75 px-4 py-2.5 backdrop-blur-xl dark:border-white/[0.08] dark:bg-neutral-950/75">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          {/* Brand mark (Cognify playful spring tilt on hover) */}
          <div className="group flex items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-neutral-900 text-white shadow-md transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105 dark:bg-white dark:text-neutral-950"
              aria-hidden="true"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 4v16" />
                <path d="M4 12h16" />
                <path d="M3 18c3-4 6-6 9-6s6 2 9 6" strokeOpacity="0.65" strokeWidth="1.8" />
              </svg>
            </div>
            <div>
              <h1 className="font-heading text-lg font-bold leading-tight tracking-tight">
                {t("appTitle")}
              </h1>
              <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                {t("appSubtitle")}
              </p>
            </div>
          </div>

          {/* Floating frosted pill controls */}
          <div className="glass-card flex flex-wrap items-center gap-2 rounded-full px-2 py-1.5">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t("privacyBadge")}</span>
            </span>

            <span
              className="surface-muted inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold"
              aria-live="polite"
            >
              <span className={`h-2 w-2 shrink-0 rounded-full ${healthDotClass}`} aria-hidden="true" />
              <span>{healthLabel}</span>
            </span>

            <label className="surface-muted relative inline-flex min-h-[32px] items-center rounded-full pl-2.5 pr-1 text-xs font-semibold">
              <span className="sr-only">Language / भाषा</span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="pointer-events-none shrink-0 text-neutral-500 dark:text-neutral-400"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M2 12h20" />
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
              </svg>
              <select
                value={lang}
                onChange={(e) => onLangChange(e.target.value as SupportedLanguage)}
                className="cursor-pointer appearance-none rounded-full bg-transparent py-1 pl-1.5 pr-6 text-xs font-semibold text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 dark:text-white dark:focus-visible:ring-white"
              >
                {LANGUAGE_OPTIONS.map((item) => (
                  <option key={item.code} value={item.code} lang={item.code} className="text-neutral-900">
                    {item.native}
                    {item.code !== "en" ? ` · ${item.english}` : ""}
                  </option>
                ))}
              </select>
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="pointer-events-none absolute right-2.5 text-neutral-500 dark:text-neutral-400"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </label>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-pressed={isDark}
              aria-label={t("themeToggleLabel")}
              className="surface-muted flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform hover:scale-105 active:scale-95"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Centered Cognify Floating Pill 3-Step Rail (strictly non-wrapping for Telugu/Hindi) */}
      <div className="no-print mx-auto mt-2 mb-5 flex max-w-6xl justify-center px-4">
        <nav
          aria-label="MedBridge 3-step workflow"
          className="glass-card inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full p-1.5"
        >
          {[
            { num: 1 as const, label: t("step1Short"), enabled: true },
            { num: 2 as const, label: t("step2Short"), enabled: hasAnalysis },
            { num: 3 as const, label: t("step3Short"), enabled: hasConfirmed },
          ].map((step) => {
            const isActive = currentStep === step.num;
            const isCompleted =
              (step.num === 1 && currentStep > 1) ||
              (step.num === 2 && hasConfirmed && currentStep !== 2);

            return (
              <button
                key={step.num}
                type="button"
                disabled={!step.enabled}
                aria-current={isActive ? "step" : undefined}
                onClick={() => step.enabled && onStepChange(step.num)}
                className={`inline-flex min-h-[38px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold transition-all ${
                  isActive
                    ? "bg-neutral-900 text-white shadow-md dark:bg-white dark:text-neutral-950"
                    : isCompleted
                      ? "bg-emerald-500/15 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300"
                      : step.enabled
                        ? "text-neutral-600 hover:bg-black/5 hover:text-neutral-950 dark:text-neutral-300 dark:hover:bg-white/10 dark:hover:text-white"
                        : "cursor-not-allowed text-neutral-400 dark:text-neutral-500"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    isActive
                      ? "bg-emerald-500 text-white"
                      : isCompleted
                        ? "bg-emerald-600 text-white"
                        : "bg-black/10 text-current dark:bg-white/10"
                  }`}
                >
                  {step.num}
                </span>
                <span>{step.label}</span>
                {step.num === 3 && (
                  <span
                    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                      isActive
                        ? "bg-white/20 text-current dark:bg-black/15"
                        : "bg-black/5 text-neutral-600 dark:bg-white/10 dark:text-neutral-300"
                    }`}
                  >
                    {!hasConfirmed && <Lock className="h-2.5 w-2.5" aria-hidden="true" />}
                    {hasConfirmed ? t("statusConfirmed") : t("statusLocked")}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </>
  );
}
