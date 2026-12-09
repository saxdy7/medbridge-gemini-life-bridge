"use client";

import { useCallback, useState } from "react";
import type { ConfirmRequest } from "@/lib/api";
import {
  deleteCase,
  forgetCase,
  loadCase,
  readRecentCases,
  rememberCase,
  saveCase,
  type RecentCase,
} from "@/lib/cases";
import type { ConfirmResponse, SavedCaseResponse, StoredCaseResponse } from "@/lib/types";

/** Clear `?case=` from the address bar without adding a history entry. */
export function clearCaseFromUrl(): void {
  if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
}

/**
 * Opt-in saved handoff links: save the verified handoff, open one from a link, delete it,
 * and the short list of links remembered on this device.
 */
export function useSavedCase() {
  const [savedCase, setSavedCase] = useState<SavedCaseResponse | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [openedFromLink, setOpenedFromLink] = useState(false);
  const [recentCases, setRecentCases] = useState<RecentCase[]>([]);
  const [confirmBody, setConfirmBody] = useState<ConfirmRequest | null>(null);

  /** Remember what was just confirmed, so it can be saved; clears any previous link. */
  const trackConfirmed = useCallback((body: ConfirmRequest | null) => {
    setConfirmBody(body);
    setSavedCase(null);
    setOpenedFromLink(false);
  }, []);

  const refreshRecent = useCallback(() => setRecentCases(readRecentCases()), []);
  const forget = useCallback((caseId: string) => setRecentCases(forgetCase(caseId)), []);

  /** Load a shared case; returns null (and forgets it locally) if it expired or was deleted. */
  const open = useCallback(async (caseId: string): Promise<StoredCaseResponse | null> => {
    try {
      const stored = await loadCase(caseId);
      const known = readRecentCases().find((c) => c.caseId === caseId);
      setConfirmBody(null);
      setOpenedFromLink(true);
      setSavedCase({
        case_id: stored.case_id,
        delete_token: known?.deleteToken ?? "",
        saved_at_utc: stored.saved_at_utc,
        expires_at_utc: stored.expires_at_utc,
        storage_backend: stored.storage_backend,
      });
      window.history.replaceState(null, "", `/?case=${encodeURIComponent(caseId)}`);
      return stored;
    } catch {
      setRecentCases(forgetCase(caseId));
      return null;
    }
  }, []);

  const save = useCallback(async (confirmed: ConfirmResponse): Promise<void> => {
    if (!confirmBody) return;
    setIsSaving(true);
    try {
      const receipt = await saveCase(confirmBody);
      setSavedCase(receipt);
      const sbar = confirmed.er_handoff_summary;
      setRecentCases(
        rememberCase({
          caseId: receipt.case_id,
          deleteToken: receipt.delete_token,
          savedAt: receipt.saved_at_utc,
          expiresAt: receipt.expires_at_utc,
          triage: sbar.triage_level,
          title: (sbar.situation || "MedBridge handoff").slice(0, 90),
        }),
      );
    } finally {
      setIsSaving(false);
    }
  }, [confirmBody]);

  const remove = useCallback(async (): Promise<void> => {
    if (!savedCase?.delete_token) return;
    await deleteCase(savedCase.case_id, savedCase.delete_token);
    setRecentCases(forgetCase(savedCase.case_id));
    setSavedCase(null);
    setOpenedFromLink(false);
    clearCaseFromUrl();
  }, [savedCase]);

  return {
    savedCase,
    isSaving,
    recentCases,
    canSave: !openedFromLink && confirmBody !== null,
    trackConfirmed,
    refreshRecent,
    forget,
    open,
    save,
    remove,
  };
}
