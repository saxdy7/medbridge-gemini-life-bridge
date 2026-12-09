"use client";

import { useEffect, useState } from "react";
import { fetchDemoCases, fetchHealth } from "@/lib/api";
import type { DemoCaseItem, HealthResponse } from "@/lib/types";

/** Backend health (for the status pill) and the demo cases, fetched once on load. */
export function useBackendStatus() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [demoCases, setDemoCases] = useState<DemoCaseItem[]>([]);
  const [demoLoading, setDemoLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((data) => active && (setHealth(data), setHealthError(false)))
      .catch(() => active && setHealthError(true));
    fetchDemoCases()
      .then((cases) => active && setDemoCases(cases))
      .catch(() => active && setDemoCases([]))
      .finally(() => active && setDemoLoading(false));
    return () => {
      active = false;
    };
  }, []);

  return { health, healthError, demoCases, demoLoading };
}
