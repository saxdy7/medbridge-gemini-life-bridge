/**
 * Opt-in saved handoffs.
 *
 * The server keeps a verified handoff for a limited time behind an unguessable link
 * (Firestore on Cloud Run). This browser keeps only a short list of those links plus their
 * delete tokens, so the user can reopen or delete a case without any account.
 */
import { getApiBase } from "./i18n";
import type { SavedCaseResponse, StoredCaseResponse, TriageLevel } from "./types";

const STORAGE_KEY = "medbridge.recentCases.v1";
const MAX_RECENT = 8;
const CASE_ID_RE = /^[A-Za-z0-9_-]{22}$/;

export interface RecentCase {
  caseId: string;
  deleteToken: string;
  savedAt: string;
  expiresAt: string;
  triage: TriageLevel;
  title: string;
}

export function isValidCaseId(id: string | null | undefined): id is string {
  return typeof id === "string" && CASE_ID_RE.test(id);
}

export function caseShareUrl(caseId: string): string {
  return `${window.location.origin}/?case=${encodeURIComponent(caseId)}`;
}

/** Recent cases that have not expired yet. Corrupt or foreign data is ignored. */
export function readRecentCases(now: number = Date.now()): RecentCase[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (c): c is RecentCase =>
        typeof c === "object" &&
        c !== null &&
        isValidCaseId((c as RecentCase).caseId) &&
        typeof (c as RecentCase).deleteToken === "string" &&
        Date.parse((c as RecentCase).expiresAt) > now,
    );
  } catch {
    return [];
  }
}

function writeRecentCases(cases: RecentCase[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cases.slice(0, MAX_RECENT)));
  } catch {
    // Storage full or disabled (private mode): the server link still works.
  }
}

export function rememberCase(entry: RecentCase): RecentCase[] {
  const next = [entry, ...readRecentCases().filter((c) => c.caseId !== entry.caseId)];
  writeRecentCases(next);
  return next.slice(0, MAX_RECENT);
}

export function forgetCase(caseId: string): RecentCase[] {
  const next = readRecentCases().filter((c) => c.caseId !== caseId);
  writeRecentCases(next);
  return next;
}

async function errorDetail(res: Response): Promise<string> {
  const body = await res.json().catch(() => ({}));
  return (body as { detail?: string }).detail || `HTTP ${res.status}`;
}

export async function saveCase(confirmBody: unknown): Promise<SavedCaseResponse> {
  const res = await fetch(`${getApiBase()}/api/cases`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(confirmBody),
  });
  if (!res.ok) throw new Error(await errorDetail(res));
  return (await res.json()) as SavedCaseResponse;
}

export async function loadCase(caseId: string): Promise<StoredCaseResponse> {
  const res = await fetch(`${getApiBase()}/api/cases/${encodeURIComponent(caseId)}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await errorDetail(res));
  return (await res.json()) as StoredCaseResponse;
}

export async function deleteCase(caseId: string, deleteToken: string): Promise<void> {
  const res = await fetch(`${getApiBase()}/api/cases/${encodeURIComponent(caseId)}`, {
    method: "DELETE",
    headers: { "X-Delete-Token": deleteToken },
  });
  if (!res.ok && res.status !== 404) throw new Error(await errorDetail(res));
}
