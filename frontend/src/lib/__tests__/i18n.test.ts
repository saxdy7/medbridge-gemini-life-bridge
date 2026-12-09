import { describe, expect, it } from "vitest";
import { translate } from "../i18n";
import type { SupportedLanguage } from "../types";

const ALL_LANGUAGES: readonly SupportedLanguage[] = [
  "en",
  "hi",
  "te",
  "ta",
  "kn",
  "ml",
  "mr",
  "bn",
  "gu",
];

describe("i18n translations", () => {
  it("supports all 9 configured languages with non-empty core UI strings", () => {
    expect(ALL_LANGUAGES).toHaveLength(9);
    for (const code of ALL_LANGUAGES) {
      expect(translate(code, "appTitle")).toBeTruthy();
      expect(translate(code, "step1Title")).toBeTruthy();
      expect(translate(code, "statelessNotice")).toBeTruthy();
      expect(translate(code, "dismissAlert")).toBeTruthy();
      expect(translate(code, "outputsTabsLabel")).toBeTruthy();
      expect(translate(code, "errorAnalyze")).toBeTruthy();
    }
  });

  it("interpolates template parameters cleanly across languages", () => {
    expect(translate("en", "factsGrounded", { grounded: 5, total: 6 })).toBe("5 / 6 facts grounded");
    expect(translate("hi", "trustScoreLabel", { score: 92 })).toContain("92");
    expect(translate("te", "checklistProgress", { done: 2, total: 4 })).toContain("2");
  });
});
