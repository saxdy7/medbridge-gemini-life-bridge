/**
 * Pure helpers for the intake step: upload validation, recording format and request building.
 * Kept free of React and the DOM (apart from FormData) so they are unit-tested directly.
 */
import type { ExtractedMedicalData, SupportedLanguage } from "./types";

export const MAX_FILES = 3;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_TYPES: ReadonlySet<string> = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

/** Why an attachment was refused; matches the i18n keys shown to the user. */
export type UploadRejection = "uploadMaxError" | "uploadTypeError" | "uploadSizeError";

/** Check one file against the limits, given how many are already attached. */
export function validateUpload(
  file: Pick<File, "type" | "size">,
  alreadyAttached: number,
): UploadRejection | null {
  if (alreadyAttached >= MAX_FILES) return "uploadMaxError";
  if (!ALLOWED_TYPES.has(file.type)) return "uploadTypeError";
  if (file.size > MAX_FILE_BYTES) return "uploadSizeError";
  return null;
}

/** "mm:ss" for a recording length in whole seconds (at least one second). */
export function formatDuration(totalSeconds: number): string {
  const secs = Math.max(1, Math.round(totalSeconds));
  const minutes = String(Math.floor(secs / 60)).padStart(2, "0");
  const seconds = String(secs % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

/** "mm:ss" live timer display (starts at "00:00"). */
export function formatTimer(totalSeconds: number): string {
  const secs = Math.max(0, Math.floor(totalSeconds));
  const minutes = String(Math.floor(secs / 60)).padStart(2, "0");
  const seconds = String(secs % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

/** Human-readable file size label for attachment chips. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** File extension the backend expects for a recorded voice note. */
export function audioExtension(mimeType: string): "mp4" | "ogg" | "webm" {
  if (mimeType.includes("mp4")) return "mp4";
  if (mimeType.includes("ogg")) return "ogg";
  return "webm";
}

/** Recorder formats in order of preference (Opus/WebM first, Safari's MP4 next). */
export const PREFERRED_AUDIO_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg",
] as const;

export interface AnalyzeInput {
  text: string;
  language: SupportedLanguage;
  demoCaseId: string;
  files: readonly File[];
  audio: Blob | null;
}

/** True when there is nothing to analyse yet. */
export function isEmptyIntake(input: AnalyzeInput): boolean {
  return !input.text && input.files.length === 0 && !input.audio && !input.demoCaseId;
}

/** Multipart body for POST /api/analyze. */
export function buildAnalyzeForm(input: AnalyzeInput): FormData {
  const form = new FormData();
  form.append("text", input.text);
  form.append("language", input.language);
  if (input.demoCaseId) form.append("demo_case_id", input.demoCaseId);
  input.files.forEach((file) => form.append("files", file, file.name));
  if (input.audio) form.append("audio", input.audio, `voice_note.${audioExtension(input.audio.type)}`);
  return form;
}

/** Drop the blank medication and allergy rows a user added but left empty. */
export function withoutBlankRows(extracted: ExtractedMedicalData): ExtractedMedicalData {
  return {
    ...extracted,
    medications: extracted.medications.filter((m) => m.name.trim().length > 0),
    allergies: extracted.allergies.filter((a) => a.substance.trim().length > 0),
  };
}
