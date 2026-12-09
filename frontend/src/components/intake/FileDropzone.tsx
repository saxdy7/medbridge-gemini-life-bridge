"use client";

import React, { useRef, useState } from "react";
import { FileText, Upload, X } from "lucide-react";
import type { TranslationKey } from "@/lib/i18n";
import { formatBytes } from "@/lib/intake";
import { CARD_TITLE } from "../ui/styles";

export interface AttachedFile {
  file: File;
  objectUrl: string | null;
}

interface FileDropzoneProps {
  files: AttachedFile[];
  onAddFiles: (incoming: FileList | File[]) => void;
  onRemoveFile: (index: number) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

/** Drag-and-drop and file picker for prescription photos or lab PDFs (max 3 files, 5 MB each). */
export function FileDropzone({ files, onAddFiles, onRemoveFile, t }: FileDropzoneProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  return (
    <div className="glass-card rounded-card p-5">
      <h3 className={CARD_TITLE}>{t("uploadTitle")}</h3>
      <div
        role="region"
        aria-label={t("uploadTitle")}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) onAddFiles(e.dataTransfer.files);
        }}
        className={`mt-3 rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
          dragOver
            ? "border-emerald-500 bg-emerald-500/10"
            : "border-black/15 bg-black/[0.02] dark:border-white/15 dark:bg-white/[0.03]"
        }`}
      >
        <Upload className="mx-auto mb-2 h-5 w-5 text-neutral-500" aria-hidden="true" />
        <p className="mb-2.5 text-sm text-neutral-600 dark:text-neutral-300">
          {t("uploadDropText")}
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          multiple
          tabIndex={-1}
          aria-label={t("uploadTitle")}
          className="sr-only"
          onChange={(e) => {
            if (e.target.files?.length) onAddFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-black/15 bg-white px-4 py-1.5 text-xs font-semibold text-neutral-900 shadow-sm transition-transform hover:bg-neutral-50 active:scale-95 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
        >
          {t("uploadBrowseBtn")}
        </button>
        <p className="mt-2.5 text-[11px] text-neutral-500 dark:text-neutral-400">
          {t("uploadLimits")}
        </p>
      </div>

      {files.length > 0 && (
        <div className="mt-3 flex flex-col gap-2" aria-live="polite">
          {files.map((entry, idx) => (
            <div
              key={`${entry.file.name}-${idx}`}
              className="surface-muted flex items-center gap-2.5 rounded-xl p-2"
            >
              {entry.objectUrl ? (
                // Local blob: preview of the user's own upload; next/image cannot optimise blob URLs.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={entry.objectUrl}
                  alt={entry.file.name}
                  className="h-9 w-9 shrink-0 rounded-lg border border-black/10 object-cover"
                />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/15 text-blue-700 dark:text-blue-300">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold">{entry.file.name}</div>
                <div className="text-[11px] text-neutral-500">{formatBytes(entry.file.size)}</div>
              </div>
              <button
                type="button"
                aria-label={`${t("removeFile")}: ${entry.file.name}`}
                onClick={() => onRemoveFile(idx)}
                className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
