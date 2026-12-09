import { describe, expect, it } from "vitest";
import {
  alertsOf,
  formatFieldValue,
  handoffPlainText,
  nextTabIndex,
  triageOf,
} from "../outputs";
import type { ClinicalAlert, ConfirmResponse } from "../types";

const SAMPLE_ALERT: ClinicalAlert = {
  severity: "CRITICAL",
  category: "DRUG_INTERACTION",
  title: "Warfarin + Aspirin",
  message: "Severe bleeding risk",
  action: "Hold aspirin and check INR",
  matched_evidence: ["warfarin", "ecosprin"],
};

function makeConfirmed(overrides: Partial<ConfirmResponse> = {}): ConfirmResponse {
  return {
    confirmed: true,
    confirmed_at_utc: "2026-12-10T03:00:00Z",
    language: "en",
    er_handoff_summary: {
      triage_level: "RED_IMMEDIATE",
      situation: "68M chest pain",
      background: "HTN, on warfarin",
      assessment: "Critical bleeding interaction",
      recommendation: "Immediate ECG and INR",
      plain_text: "S: 68M chest pain\nR: Immediate ECG",
    },
    medication_allergy_checklist: [],
    red_flag_alerts: [SAMPLE_ALERT],
    qr_health_card: {
      qr_svg_data_uri: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
      compact_payload_text: "MEDBRIDGE|68M",
      card_fields: {},
    },
    safety_recheck: {
      triage_level: "ORANGE_URGENT",
      drug_interactions: [SAMPLE_ALERT],
      allergy_conflicts: [],
      red_flags: [],
      total_alerts: 1,
      critical_count: 1,
      high_count: 0,
    },
    stateless_notice: "RAM only",
    ...overrides,
  };
}

describe("outputs helpers", () => {
  it("triageOf prefers er_handoff_summary.triage_level, then safety_recheck, then GREEN_STANDARD", () => {
    expect(triageOf(makeConfirmed())).toBe("RED_IMMEDIATE");

    const fallbackToRecheck = makeConfirmed({
      er_handoff_summary: {
        ...makeConfirmed().er_handoff_summary,
        triage_level: "" as ConfirmResponse["er_handoff_summary"]["triage_level"],
      },
    });
    expect(triageOf(fallbackToRecheck)).toBe("ORANGE_URGENT");

    const fallbackToGreen = makeConfirmed({
      er_handoff_summary: {
        ...makeConfirmed().er_handoff_summary,
        triage_level: "" as ConfirmResponse["er_handoff_summary"]["triage_level"],
      },
      safety_recheck: {
        ...makeConfirmed().safety_recheck,
        triage_level: "" as ConfirmResponse["safety_recheck"]["triage_level"],
      },
    });
    expect(triageOf(fallbackToGreen)).toBe("GREEN_STANDARD");
  });

  it("alertsOf returns red_flag_alerts when non-empty and falls back to combined safety_recheck alerts", () => {
    expect(alertsOf(makeConfirmed())).toEqual([SAMPLE_ALERT]);

    const allergyAlert: ClinicalAlert = { ...SAMPLE_ALERT, category: "ALLERGY_CONFLICT", title: "Penicillin" };
    const redFlag: ClinicalAlert = { ...SAMPLE_ALERT, category: "RED_FLAG_SYMPTOM", title: "Chest pain" };
    const combined = makeConfirmed({
      red_flag_alerts: [],
      safety_recheck: {
        triage_level: "RED_IMMEDIATE",
        red_flags: [redFlag],
        allergy_conflicts: [allergyAlert],
        drug_interactions: [SAMPLE_ALERT],
        total_alerts: 3,
        critical_count: 3,
        high_count: 0,
      },
    });
    expect(alertsOf(combined)).toEqual([redFlag, allergyAlert, SAMPLE_ALERT]);
  });

  it("formatFieldValue formats non-empty arrays, strings, and falls back cleanly", () => {
    expect(formatFieldValue(["Penicillin", "Sulfa"], "None")).toBe("Penicillin, Sulfa");
    expect(formatFieldValue([], "None")).toBe("None");
    expect(formatFieldValue("O+", "Unknown")).toBe("O+");
    expect(formatFieldValue("   ", "Unknown")).toBe("Unknown");
    expect(formatFieldValue(null, "Unknown")).toBe("Unknown");
  });

  it("handoffPlainText uses server plain_text when present and joins SBAR sections otherwise", () => {
    expect(handoffPlainText(makeConfirmed())).toBe("S: 68M chest pain\nR: Immediate ECG");

    const withoutPlain = makeConfirmed({
      er_handoff_summary: {
        ...makeConfirmed().er_handoff_summary,
        plain_text: "",
      },
    });
    expect(handoffPlainText(withoutPlain)).toBe(
      "68M chest pain\n\nHTN, on warfarin\n\nCritical bleeding interaction\n\nImmediate ECG and INR",
    );
  });

  it("nextTabIndex wraps around on ArrowRight/ArrowLeft and jumps on Home/End", () => {
    expect(nextTabIndex("ArrowRight", 0, 4)).toBe(1);
    expect(nextTabIndex("ArrowRight", 3, 4)).toBe(0);
    expect(nextTabIndex("ArrowLeft", 0, 4)).toBe(3);
    expect(nextTabIndex("ArrowLeft", 2, 4)).toBe(1);
    expect(nextTabIndex("Home", 2, 4)).toBe(0);
    expect(nextTabIndex("End", 1, 4)).toBe(3);
    expect(nextTabIndex("Enter", 1, 4)).toBeNull();
  });
});
