"use client";

import React, { useRef } from "react";
import { nextTabIndex } from "@/lib/outputs";

export interface TabSpec<Id extends string> {
  id: Id;
  label: string;
  icon: React.ReactNode;
}

interface OutputTabsProps<Id extends string> {
  tabs: TabSpec<Id>[];
  active: Id;
  onSelect: (id: Id) => void;
  label: string;
}

/** ARIA tablist with roving focus: arrow keys, Home and End move between tabs. */
export function OutputTabs<Id extends string>({ tabs, active, onSelect, label }: OutputTabsProps<Id>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    const next = nextTabIndex(event.key, index, tabs.length);
    if (next === null) return;
    event.preventDefault();
    onSelect(tabs[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      className="no-print glass-card inline-flex w-fit max-w-full flex-wrap gap-1 rounded-full p-1.5"
    >
      {tabs.map((tab, index) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[index] = el;
            }}
            id={`tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(tab.id)}
            onKeyDown={(e) => onKeyDown(e, index)}
            className={`inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold transition-all active:scale-95 ${
              selected
                ? "bg-neutral-900 text-white shadow-md dark:bg-white dark:text-neutral-950"
                : "text-neutral-600 hover:bg-black/5 hover:text-neutral-950 dark:text-neutral-300 dark:hover:bg-white/10 dark:hover:text-white"
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

/** A tab panel linked to its tab; hidden panels stay in the DOM so "Print" includes every section. */
export function TabPanel({ id, active, children }: { id: string; active: boolean; children: React.ReactNode }) {
  return (
    <div
      id={`panel-${id}`}
      role="tabpanel"
      aria-labelledby={`tab-${id}`}
      tabIndex={0}
      className={`glass-card print-block rounded-card p-5 ${active ? "block" : "hidden"}`}
    >
      {children}
    </div>
  );
}
