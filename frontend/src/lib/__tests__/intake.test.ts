import { describe, expect, it } from "vitest";
import {
  audioExtension,
  buildAnalyzeForm,
  formatBytes,
  formatDuration,
  formatTimer,
  isEmptyIntake,
  MAX_FILE_BYTES,
  MAX_FILES,
  validateUpload,
  withoutBlankRows,
  type AnalyzeInput,
} from "../intake";
import type { ExtractedMedicalData } from "../types";

const baseInput: AnalyzeInput = { text: "", language: "en", demoCaseId: "", files: [], audio: null };

describe("validateUpload", () => {
  it("accepts a small JPEG", () => {
    expect(validateUpload({ type: "image/jpeg", size: 1000 }, 0)).toBeNull();
  });
  it("refuses a fourth file", () => {
    expect(validateUpload({ type: "image/png", size: 10 }, MAX_FILES)).toBe("uploadMaxError");
  });
  it("refuses unsupported types such as executables", () => {
    expect(validateUpload({ type: "application/x-msdownload", size: 10 }, 0)).toBe("uploadTypeError");
  });
  it("refuses files over 5 MB", () => {
    expect(validateUpload({ type: "application/pdf", size: MAX_FILE_BYTES + 1 }, 0)).toBe("uploadSizeError");
  });
});

describe("formatDuration", () => {
  it.each([
    [0, "00:01"],
    [9.4, "00:09"],
    [65, "01:05"],
    [600, "10:00"],
  ])("%s s -> %s", (secs, expected) => {
    expect(formatDuration(secs)).toBe(expected);
  });
});

describe("formatTimer / formatBytes", () => {
  it("formats live recording timer starting at 00:00", () => {
    expect(formatTimer(0)).toBe("00:00");
    expect(formatTimer(75)).toBe("01:15");
    expect(formatTimer(-3)).toBe("00:00");
  });

  it("formats human-readable attachment sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(1.5 * 1024 * 1024)).toBe("1.50 MB");
  });
});

describe("audioExtension", () => {
  it.each([
    ["audio/mp4", "mp4"],
    ["audio/ogg;codecs=opus", "ogg"],
    ["audio/webm;codecs=opus", "webm"],
    ["", "webm"],
  ])("%s -> %s", (mime, ext) => {
    expect(audioExtension(mime)).toBe(ext);
  });
});

describe("isEmptyIntake / buildAnalyzeForm", () => {
  it("treats an intake with nothing in it as empty", () => {
    expect(isEmptyIntake(baseInput)).toBe(true);
    expect(isEmptyIntake({ ...baseInput, demoCaseId: "hi_chest_pain" })).toBe(false);
  });

  it("builds the multipart body the backend expects", () => {
    const file = new File(["%PDF"], "report.pdf", { type: "application/pdf" });
    const audio = new Blob(["x"], { type: "audio/mp4" });
    const form = buildAnalyzeForm({ ...baseInput, text: "chest pain", language: "hi", files: [file], audio });
    expect(form.get("text")).toBe("chest pain");
    expect(form.get("language")).toBe("hi");
    expect(form.has("demo_case_id")).toBe(false);
    expect((form.get("files") as File).name).toBe("report.pdf");
    expect((form.get("audio") as File).name).toBe("voice_note.mp4");
  });
});

describe("withoutBlankRows", () => {
  it("drops medication and allergy rows left empty by the reviewer", () => {
    const extracted = {
      medications: [
        { name: "Warfarin", generic_name: "", dose: "5mg", frequency: "OD", source_quote: "warfarin 5mg" },
        { name: "  ", generic_name: "", dose: "", frequency: "", source_quote: "" },
      ],
      allergies: [{ substance: "", reaction: "", severity: "HIGH", source_quote: "" }],
    } as unknown as ExtractedMedicalData;
    const cleaned = withoutBlankRows(extracted);
    expect(cleaned.medications.map((m) => m.name)).toEqual(["Warfarin"]);
    expect(cleaned.allergies).toEqual([]);
    expect(extracted.medications).toHaveLength(2); // input untouched
  });
});
