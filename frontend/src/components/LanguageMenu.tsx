"use client";

import { useEffect, useId, useRef, useState } from "react";
import { LANGUAGE_OPTIONS } from "@/lib/i18n";
import type { SupportedLanguage } from "@/lib/types";

interface LanguageMenuProps {
  lang: SupportedLanguage;
  onChange: (lang: SupportedLanguage) => void;
}

/**
 * Accessible language picker (WAI-ARIA listbox pattern): button + popover listbox,
 * arrow keys / Home / End / type-ahead, Enter or Space to choose, Escape to close,
 * click outside to dismiss, focus returns to the trigger.
 */
export function LanguageMenu({ lang, onChange }: LanguageMenuProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  const currentIndex = Math.max(
    0,
    LANGUAGE_OPTIONS.findIndex((o) => o.code === lang),
  );
  const current = LANGUAGE_OPTIONS[currentIndex];

  useEffect(() => {
    if (!open) return;
    setActive(currentIndex);
    listRef.current?.focus();
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open, currentIndex]);

  useEffect(() => {
    if (!open) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  const choose = (index: number) => {
    onChange(LANGUAGE_OPTIONS[index].code);
    close();
  };

  const onListKey = (e: React.KeyboardEvent) => {
    const last = LANGUAGE_OPTIONS.length - 1;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((i) => (i >= last ? 0 : i + 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive((i) => (i <= 0 ? last : i - 1));
        break;
      case "Home":
        e.preventDefault();
        setActive(0);
        break;
      case "End":
        e.preventDefault();
        setActive(last);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        choose(active);
        break;
      case "Escape":
        e.preventDefault();
        close();
        break;
      case "Tab":
        setOpen(false);
        break;
      default:
        if (e.key.length === 1) {
          const k = e.key.toLowerCase();
          const hit = LANGUAGE_OPTIONS.findIndex(
            (o, i) => i > active && o.english.toLowerCase().startsWith(k),
          );
          const wrap = LANGUAGE_OPTIONS.findIndex((o) => o.english.toLowerCase().startsWith(k));
          const next = hit >= 0 ? hit : wrap;
          if (next >= 0) setActive(next);
        }
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`Language: ${current.english}`}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={`surface-muted inline-flex min-h-[32px] items-center gap-1.5 rounded-full py-1 pl-2.5 pr-2 text-xs font-semibold text-neutral-900 transition-all hover:bg-black/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 active:scale-95 dark:text-white dark:hover:bg-white/[0.1] dark:focus-visible:outline-white ${
          open ? "ring-2 ring-neutral-900/10 dark:ring-white/20" : ""
        }`}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="shrink-0 text-neutral-500 dark:text-neutral-400"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <path d="M2 12h20" />
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
        </svg>
        <span lang={current.code}>{current.native}</span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`shrink-0 text-neutral-500 transition-transform duration-200 motion-reduce:transition-none dark:text-neutral-400 ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          tabIndex={-1}
          aria-label="Choose language"
          aria-activedescendant={`${listId}-${active}`}
          onKeyDown={onListKey}
          className="lang-menu focus:outline-none absolute right-0 top-[calc(100%+8px)] z-[60] max-h-[min(75vh,480px)] w-60 overflow-y-auto rounded-2xl border border-black/[0.08] bg-white/95 p-1.5 shadow-[0_16px_48px_-12px_rgba(0,0,0,0.25)] outline-none focus-visible:outline-none backdrop-blur-xl dark:border-white/[0.1] dark:bg-neutral-900/95"
        >
          {LANGUAGE_OPTIONS.map((o, i) => {
            const selected = o.code === lang;
            const isActive = i === active;
            return (
              <li
                key={o.code}
                id={`${listId}-${i}`}
                data-index={i}
                role="option"
                aria-selected={selected}
                onPointerMove={() => setActive(i)}
                onClick={() => choose(i)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 transition-colors ${
                  isActive ? "bg-black/[0.05] ring-2 ring-inset ring-emerald-500/70 dark:bg-white/[0.08]" : ""
                }`}
              >
                <span className="flex min-w-0 flex-col leading-tight">
                  <span
                    lang={o.code}
                    className={`truncate text-sm ${
                      selected ? "font-bold text-neutral-950 dark:text-white" : "font-semibold text-neutral-800 dark:text-neutral-100"
                    }`}
                  >
                    {o.native}
                  </span>
                  {o.code !== "en" && (
                    <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">{o.english}</span>
                  )}
                </span>
                {selected && (
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  >
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
