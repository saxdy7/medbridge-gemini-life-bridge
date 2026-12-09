/** Pure presentation logic for the five verification layers (no React, unit-tested). */
import type { TranslationKey } from "./i18n";
import type { VerificationReport } from "./types";

export type LayerTone = "pass" | "warn" | "critical";

/** Badge colour family; matches backend severities and triage levels. */
export type Severity = "CRITICAL" | "HIGH" | "VERIFIED" | "INFO";

export interface MatrixLayer {
  name: string;
  tone: LayerTone;
  badge: string;
  badgeSev: Severity;
  detail: string;
}

export type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

/** Minimum Pass 2 auditor trust score shown as a pass. */
export const TRUST_PASS_THRESHOLD = 75;

const RED = new Set(["CRITICAL", "RED_IMMEDIATE"]);
const AMBER = new Set(["HIGH", "ORANGE_URGENT", "YELLOW_DELAYED"]);
const GREEN = new Set(["VERIFIED", "GREEN_STANDARD", "NORMAL", "PASS"]);

/** Colour family for any severity, triage level or flag string from the backend. */
export function severityFamily(value: string): "red" | "amber" | "green" | "blue" {
  const upper = value.toUpperCase();
  if (RED.has(upper)) return "red";
  if (AMBER.has(upper)) return "amber";
  if (GREEN.has(upper)) return "green";
  return "blue";
}

/** One row per layer: name, tone, badge text and a short detail line. */
export function buildMatrixLayers(v: VerificationReport, isConfirmed: boolean, t: Translate): MatrixLayer[] {
  const { layer1_schema_valid: l1, layer2_quote_grounding: l2, layer3_gemini_auditor: l3 } = v;
  const l4 = v.layer4_safety_engine;
  const l5 = isConfirmed || v.layer5_user_confirmed;
  const auditorPass = l3.passed && l3.trust_score >= TRUST_PASS_THRESHOLD;

  let safetyTone: LayerTone = "pass";
  if (l4.critical_count > 0) safetyTone = "critical";
  else if (l4.high_count > 0) safetyTone = "warn";

  let safetyBadge = t("statusPass");
  let safetySev: Severity = "VERIFIED";
  if (l4.critical_count > 0) {
    safetyBadge = t("statusCritical");
    safetySev = "CRITICAL";
  } else if (l4.total_alerts > 0) {
    safetyBadge = t("statusWarn");
    safetySev = "HIGH";
  }

  return [
    {
      name: t("layer1Name"),
      tone: l1 ? "pass" : "critical",
      badge: l1 ? t("statusPass") : t("statusWarn"),
      badgeSev: l1 ? "VERIFIED" : "CRITICAL",
      detail: "Pydantic v2",
    },
    {
      name: t("layer2Name"),
      tone: l2.passed ? "pass" : "warn",
      badge: l2.passed ? t("statusPass") : t("statusWarn"),
      badgeSev: l2.passed ? "VERIFIED" : "HIGH",
      detail: t("factsGrounded", { grounded: l2.grounded_count, total: l2.total_facts }),
    },
    {
      name: t("layer3Name"),
      tone: auditorPass ? "pass" : "warn",
      badge: t("trustScoreLabel", { score: l3.trust_score }),
      badgeSev: auditorPass ? "VERIFIED" : "HIGH",
      detail: l3.passed ? t("statusPass") : t("statusWarn"),
    },
    {
      name: t("layer4Name"),
      tone: safetyTone,
      badge: safetyBadge,
      badgeSev: safetySev,
      detail: `${l4.total_alerts} alert(s) · ${l4.triage_level}`,
    },
    {
      name: t("layer5Name"),
      tone: l5 ? "pass" : "warn",
      badge: l5 ? t("statusConfirmed") : t("statusLocked"),
      badgeSev: l5 ? "VERIFIED" : "HIGH",
      detail: l5 ? t("statusPass") : t("gateBannerTitle"),
    },
  ];
}

/** Replace the item at `index` with a patched copy (immutable). */
export function updateAt<T>(items: readonly T[], index: number, patch: Partial<T>): T[] {
  return items.map((item, i) => (i === index ? { ...item, ...patch } : item));
}

/** Remove the item at `index` (immutable). */
export function removeAt<T>(items: readonly T[], index: number): T[] {
  return items.filter((_, i) => i !== index);
}

/** Marks rows the reviewer added by hand, so they are never shown as model-grounded quotes. */
export const USER_ADDED_QUOTE = "User-added during verification review";
