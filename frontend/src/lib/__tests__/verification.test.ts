import { describe, expect, it } from "vitest";
import { buildMatrixLayers, removeAt, severityFamily, updateAt, type Translate } from "../verification";
import type { VerificationReport } from "../types";

const t: Translate = (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key);

function report(overrides: Partial<VerificationReport> = {}): VerificationReport {
  return {
    layer1_schema_valid: true,
    layer2_quote_grounding: { passed: true, grounded_count: 4, total_facts: 4, ungrounded_items: [] },
    layer3_gemini_auditor: { passed: true, trust_score: 95, discrepancies: [], missing_critical_info: [], summary: "" },
    layer4_safety_engine: {
      red_flags: [],
      allergy_conflicts: [],
      drug_interactions: [],
      normalized_medications: [],
      total_alerts: 0,
      critical_count: 0,
      high_count: 0,
      triage_level: "GREEN_STANDARD",
    },
    layer5_user_confirmed: false,
    ...overrides,
  } as VerificationReport;
}

describe("severityFamily", () => {
  it.each([
    ["CRITICAL", "red"],
    ["red_immediate", "red"],
    ["ORANGE_URGENT", "amber"],
    ["GREEN_STANDARD", "green"],
    ["INFO", "blue"],
  ])("%s -> %s", (value, family) => {
    expect(severityFamily(value)).toBe(family);
  });
});

describe("buildMatrixLayers", () => {
  it("shows five layers with the human gate locked until confirmation", () => {
    const layers = buildMatrixLayers(report(), false, t);
    expect(layers).toHaveLength(5);
    expect(layers.slice(0, 4).every((l) => l.tone === "pass")).toBe(true);
    expect(layers[4]).toMatchObject({ tone: "warn", badge: "statusLocked" });
    expect(buildMatrixLayers(report(), true, t)[4]).toMatchObject({ tone: "pass", badge: "statusConfirmed" });
  });

  it("marks the safety layer critical when there is a critical alert", () => {
    const base = report();
    const critical = report({
      layer4_safety_engine: { ...base.layer4_safety_engine, total_alerts: 1, critical_count: 1, triage_level: "RED_IMMEDIATE" },
    });
    expect(buildMatrixLayers(critical, false, t)[3]).toMatchObject({ tone: "critical", badgeSev: "CRITICAL" });
  });

  it("warns when the auditor trust score is below the threshold", () => {
    const base = report();
    const low = report({ layer3_gemini_auditor: { ...base.layer3_gemini_auditor, trust_score: 60 } });
    expect(buildMatrixLayers(low, false, t)[2]).toMatchObject({ tone: "warn", badgeSev: "HIGH" });
  });
});

describe("updateAt / removeAt", () => {
  it("returns new arrays and leaves the input untouched", () => {
    const rows = [{ a: 1 }, { a: 2 }];
    expect(updateAt(rows, 1, { a: 9 })).toEqual([{ a: 1 }, { a: 9 }]);
    expect(removeAt(rows, 0)).toEqual([{ a: 2 }]);
    expect(rows).toEqual([{ a: 1 }, { a: 2 }]);
  });
});
