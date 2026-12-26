"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import * as allocationsApi from "./api";
import type { AllocationFormValues } from "./schema";

export const allocationKeys = {
  all: ["allocations"] as const,
  targets: ["allocations", "targets"] as const,
  analytics: ["allocations", "analytics"] as const,
  detail: (id: string) => ["allocations", "detail", id] as const,
};

export function useAllocations() {
  return useQuery({
    queryKey: allocationKeys.all,
    queryFn: allocationsApi.fetchAllocations,
  });
}

export function useDistributionOverview() {
  return useQuery({
    queryKey: ["distribution-overview"] as const,
    queryFn: allocationsApi.fetchDistributionOverview,
  });
}

export function useManufacturingRequests() {
  return useQuery({
    queryKey: ["manufacturing-requests"] as const,
    queryFn: allocationsApi.fetchManufacturingRequests,
  });
}

export function useProcurementRequests() {
  return useQuery({
    queryKey: ["procurement-requests"] as const,
    queryFn: allocationsApi.fetchProcurementRequests,
  });
}

export function useReturns() {
  return useQuery({
    queryKey: ["allocation-returns"] as const,
    queryFn: allocationsApi.fetchReturns,
  });
}

export function useAcceptReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      mode,
      note,
    }: {
      id: string;
      mode?: "scrap" | "replace";
      note?: string;
    }) => allocationsApi.acceptReturn(id, mode ?? "scrap", note),
    onSuccess: (_d, { mode }) => {
      qc.invalidateQueries({ queryKey: ["allocation-returns"] });
      qc.invalidateQueries({ queryKey: ["items"] });
      qc.invalidateQueries({ queryKey: ["warehouses"] });
      qc.invalidateQueries({ queryKey: ["production-stores"] });
      toast.success(
        mode === "replace"
          ? "Return accepted — damaged scrapped, replacement allocated"
          : "Return accepted — stock updated",
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRejectReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      allocationsApi.rejectReturn(id, note),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["allocation-returns"] });
      toast.success("Return rejected");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useCreateReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: allocationsApi.createReturn,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["allocation-returns"] });
      qc.invalidateQueries({ queryKey: ["items"] });
      qc.invalidateQueries({ queryKey: ["warehouses"] });
      qc.invalidateQueries({ queryKey: ["production-stores"] });
      const n = res.entries.length;
      toast.success(
        n <= 1
          ? `Returned — ${res.entries[0]?.name ?? "posted"}`
          : `Returned — ${n} entries posted`,
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useCreateMaterialRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: allocationsApi.createMaterialRequest,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["procurement-requests"] });
      qc.invalidateQueries({ queryKey: ["purchase-requisitions"] });
      toast.success(`Raised ${res.name} → Purchasing`, {
        description: `${res.itemCount} item(s) to procure`,
      });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useAllocationAnalytics() {
  return useQuery({
    queryKey: allocationKeys.analytics,
    queryFn: allocationsApi.fetchAllocationAnalytics,
  });
}

export function useAllocation(id?: string) {
  return useQuery({
    queryKey: allocationKeys.detail(id ?? ""),
    queryFn: () => allocationsApi.fetchAllocation(id as string),
    enabled: !!id,
  });
}

export function useAllocationTargets(mine = false) {
  return useQuery({
    queryKey: [...allocationKeys.targets, mine] as const,
    queryFn: () => allocationsApi.fetchAllocationTargets(mine),
    staleTime: 5 * 60_000,
  });
}

export function useCreateAllocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: AllocationFormValues) =>
      allocationsApi.createAllocation(values),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: allocationKeys.all });
      qc.invalidateQueries({ queryKey: ["items"] });
      qc.invalidateQueries({ queryKey: ["warehouses"] });
      qc.invalidateQueries({ queryKey: ["production-stores"] });
      const n = res.entries.length;
      toast.success(
        n === 1
          ? `Allocated — ${res.entries[0].name} posted`
          : `Allocated — ${n} transfers posted (one per warehouse)`,
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
