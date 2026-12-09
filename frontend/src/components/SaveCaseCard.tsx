"use client";

import { Cloud, Copy, Link2, Loader2, Trash2 } from "lucide-react";
import { translate } from "@/lib/i18n";
import type { SavedCaseResponse, SupportedLanguage } from "@/lib/types";

interface SaveCaseCardProps {
  lang: SupportedLanguage;
  /** Present once the user chose to save; null before. */
  saved: SavedCaseResponse | null;
  /** False when the case was opened from a link (it is already saved). */
  canSave: boolean;
  isSaving: boolean;
  shareUrl: string | null;
  onSave: () => void;
  onCopyLink: () => void;
  onDelete: () => void;
}

function formatExpiry(iso: string, lang: SupportedLanguage): string {
  const locale = lang === "en" ? "en-IN" : `${lang}-IN`;
  try {
    return new Date(iso).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return iso;
  }
}

/** Opt-in "save a handoff link" panel shown under the verified outputs. */
export function SaveCaseCard({
  lang,
  saved,
  canSave,
  isSaving,
  shareUrl,
  onSave,
  onCopyLink,
  onDelete,
}: SaveCaseCardProps) {
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
    translate(lang, key, params);

  if (!saved && !canSave) return null;

  return (
    <section
      aria-labelledby="save-case-title"
      aria-live="polite"
      className="no-print glass-card flex flex-col gap-3 rounded-card p-5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
          aria-hidden="true"
        >
          {saved ? <Link2 className="h-4 w-4" /> : <Cloud className="h-4 w-4" />}
        </span>
        <div className="min-w-0">
          <h3 id="save-case-title" className="font-heading text-base font-bold">
            {saved ? t("caseSavedTitle") : t("saveCaseTitle")}
          </h3>
          {saved ? (
            <>
              <p className="mt-0.5 break-all text-xs font-medium text-neutral-700 dark:text-neutral-200">
                {shareUrl}
              </p>
              <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                {t("caseExpires", { time: formatExpiry(saved.expires_at_utc, lang) })} ·{" "}
                {saved.storage_backend === "firestore" ? t("storedInFirestore") : t("storedInMemory")}
              </p>
            </>
          ) : (
            <p className="mt-0.5 max-w-prose text-xs text-neutral-600 dark:text-neutral-400">{t("saveCaseHint")}</p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap gap-2">
        {saved ? (
          <>
            <button
              type="button"
              onClick={onCopyLink}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-neutral-900 px-4 py-1.5 text-xs font-semibold text-white transition-transform hover:bg-neutral-800 active:scale-95 dark:bg-white dark:text-neutral-950"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              {t("copyLinkBtn")}
            </button>
            {saved.delete_token && (
              <button
                type="button"
                onClick={onDelete}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-red-700/40 px-4 py-1.5 text-xs font-semibold text-red-700 transition-transform hover:bg-red-50 active:scale-95 dark:text-red-400 dark:hover:bg-red-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t("deleteCaseBtn")}
              </button>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={onSave}
            disabled={isSaving}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white transition-transform hover:bg-emerald-800 active:scale-95 disabled:cursor-wait disabled:opacity-70"
          >
            {isSaving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isSaving ? t("savingCase") : t("saveCaseBtn")}
          </button>
        )}
      </div>
    </section>
  );
}
