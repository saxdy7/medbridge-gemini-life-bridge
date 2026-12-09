/** Pure helpers for the verified-outputs step (no React, unit-tested). */
import type { ClinicalAlert, ConfirmResponse, TriageLevel } from "./types";

/** Overall triage of a confirmed handoff, falling back to the safety recheck, then green. */
export function triageOf(confirmed: ConfirmResponse): TriageLevel {
  return confirmed.er_handoff_summary.triage_level || confirmed.safety_recheck?.triage_level || "GREEN_STANDARD";
}

/** Alerts to show: the curated red-flag list, else every alert from the safety recheck. */
export function alertsOf(confirmed: ConfirmResponse): ClinicalAlert[] {
  if (confirmed.red_flag_alerts.length > 0) return confirmed.red_flag_alerts;
  const recheck = confirmed.safety_recheck;
  return [...(recheck?.red_flags ?? []), ...(recheck?.allergy_conflicts ?? []), ...(recheck?.drug_interactions ?? [])];
}

/** Display text for a QR card field that may be a list, a string or missing. */
export function formatFieldValue(value: unknown, fallback: string): string {
  if (Array.isArray(value)) return value.length ? value.join(", ") : fallback;
  if (typeof value === "string" && value.trim()) return value;
  return fallback;
}

/** Plain-text SBAR for the clipboard (the server's text when present). */
export function handoffPlainText(confirmed: ConfirmResponse): string {
  const sbar = confirmed.er_handoff_summary;
  return sbar.plain_text || [sbar.situation, sbar.background, sbar.assessment, sbar.recommendation].join("\n\n");
}

/** Index of the next tab for arrow / Home / End keys (wraps around), or null for other keys. */
export function nextTabIndex(key: string, current: number, count: number): number | null {
  switch (key) {
    case "ArrowRight":
      return (current + 1) % count;
    case "ArrowLeft":
      return (current - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}
