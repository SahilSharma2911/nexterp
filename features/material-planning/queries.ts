"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import * as api from "./api";

export function useBomRequirement(
  bomId: string,
  qty: number,
  warehouseId: string,
) {
  return useQuery({
    queryKey: ["material-planning", bomId, qty, warehouseId] as const,
    queryFn: () =>
      api.fetchBomRequirement({
        bomId,
        qty,
        warehouseId: warehouseId || undefined,
      }),
    enabled: !!bomId && qty > 0,
    staleTime: 10_000,
  });
}

export function useMaterialPlanRuns() {
  return useQuery({
    queryKey: ["material-plan-runs"] as const,
    queryFn: api.fetchMaterialPlanRuns,
  });
}

export function useSaveMaterialPlanRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.saveMaterialPlanRun,
    onSuccess: () => {
      toast.success("Plan saved");
      qc.invalidateQueries({ queryKey: ["material-plan-runs"] });
    },
    onError: () => toast.error("Couldn't save the plan"),
  });
}
