import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteCase, forgetCase, isValidCaseId, readRecentCases, rememberCase, saveCase, type RecentCase } from "../cases";
import { errorDetail, type ConfirmRequest } from "../api";

const ID = "abcdefghijklmnopqrstuv"; // 22 url-safe characters
const future = new Date(Date.now() + 3_600_000).toISOString();

const entry = (caseId: string, expiresAt = future): RecentCase => ({
  caseId,
  deleteToken: "token",
  savedAt: new Date().toISOString(),
  expiresAt,
  triage: "RED_IMMEDIATE",
  title: "Chest pain",
});

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("isValidCaseId", () => {
  it("accepts only 22-character URL-safe ids", () => {
    expect(isValidCaseId(ID)).toBe(true);
    expect(isValidCaseId("short")).toBe(false);
    expect(isValidCaseId("../../etc/passwd/aaaaaa")).toBe(false);
    expect(isValidCaseId(null)).toBe(false);
  });
});

describe("recent cases on this device", () => {
  it("remembers newest first, without duplicates, and forgets on request", () => {
    rememberCase(entry(ID));
    const other = "B".repeat(22);
    rememberCase(entry(other));
    rememberCase(entry(ID));
    expect(readRecentCases().map((c) => c.caseId)).toEqual([ID, other]);
    expect(forgetCase(ID).map((c) => c.caseId)).toEqual([other]);
  });

  it("drops expired links and ignores corrupt storage", () => {
    rememberCase(entry(ID, new Date(Date.now() - 1000).toISOString()));
    expect(readRecentCases()).toEqual([]);
    window.localStorage.setItem("medbridge.recentCases.v1", "{not json");
    expect(readRecentCases()).toEqual([]);
  });
});

describe("API errors", () => {
  it("uses the server's detail message, else names the status", async () => {
    expect(await errorDetail(new Response(JSON.stringify({ detail: "Too many requests" }), { status: 429 }))).toBe(
      "Too many requests",
    );
    expect(await errorDetail(new Response("oops", { status: 500 }), "Save failed")).toBe("Save failed (HTTP 500)");
  });

  it("saveCase surfaces the server error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ detail: "Not confirmed" }), { status: 403 })));
    await expect(saveCase({} as ConfirmRequest)).rejects.toThrow("Not confirmed");
  });

  it("deleteCase treats an already-deleted case (404) as done", async () => {
    const fetchMock = vi.fn(async () => new Response("", { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(deleteCase(ID, "token")).resolves.toBeUndefined();
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.headers).toEqual({ "X-Delete-Token": "token" });
  });
});
