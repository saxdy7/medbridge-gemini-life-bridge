/** Typed calls to the MedBridge backend. Errors carry the server's `detail` message when present. */
import { getApiBase } from "./i18n";
import type { AnalyzeResponse, ConfirmResponse, DemoCaseItem, ExtractedMedicalData, HealthResponse, SupportedLanguage } from "./types";

/** Body for POST /api/confirm (also what an opt-in saved handoff is built from). */
export interface ConfirmRequest {
  analysis_id: string;
  confirmation_token: string;
  user_confirmed: true;
  language: SupportedLanguage;
  extracted: ExtractedMedicalData;
}

/** The server's error message, or a short fallback naming the HTTP status. */
export async function errorDetail(res: Response, fallback = "Request failed"): Promise<string> {
  const body: unknown = await res.json().catch(() => ({}));
  const detail = typeof body === "object" && body !== null ? (body as { detail?: unknown }).detail : undefined;
  return typeof detail === "string" && detail ? detail : `${fallback} (HTTP ${res.status})`;
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${getApiBase()}${path}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await errorDetail(res));
  return (await res.json()) as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return getJson<HealthResponse>("/health");
}

export async function fetchDemoCases(): Promise<DemoCaseItem[]> {
  const data = await getJson<{ cases?: unknown }>("/api/demo-cases");
  return Array.isArray(data.cases) ? (data.cases as DemoCaseItem[]) : [];
}

export async function analyzeIntake(form: FormData): Promise<AnalyzeResponse> {
  const res = await fetch(`${getApiBase()}/api/analyze`, { method: "POST", body: form });
  if (!res.ok) throw new Error(await errorDetail(res, "Analysis failed"));
  return (await res.json()) as AnalyzeResponse;
}

export async function confirmIntake(body: ConfirmRequest): Promise<ConfirmResponse> {
  const res = await fetch(`${getApiBase()}/api/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await errorDetail(res, "Confirmation failed"));
  return (await res.json()) as ConfirmResponse;
}
