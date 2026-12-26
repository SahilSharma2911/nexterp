"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import * as distributionApi from "./api";
import type { DealerReturnFormValues } from "./schema";

export const distributionKeys = {
  overview: ["dealer-distribution", "overview"] as const,
  allocations: ["dealer-distribution", "allocations"] as const,
  returns: ["dealer-distribution", "returns"] as const,
  return: (id: string) => ["dealer-distribution", "return", id] as const,
};

export function useDealerOverview() {
  return useQuery({
    queryKey: distributionKeys.overview,
    queryFn: distributionApi.fetchDealerOverview,
  });
}

export function useDealerAllocations() {
  return useQuery({
    queryKey: distributionKeys.allocations,
    queryFn: distributionApi.fetchDealerAllocations,
  });
}

export function useDealerReturns() {
  return useQuery({
    queryKey: distributionKeys.returns,
    queryFn: distributionApi.fetchDealerReturns,
  });
}

export function useDealerReturn(id?: string) {
  return useQuery({
    queryKey: distributionKeys.return(id ?? ""),
    queryFn: () => distributionApi.fetchDealerReturn(id as string),
    enabled: !!id,
  });
}

function invalidateAll(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ["dealer-distribution"] });
  qc.invalidateQueries({ queryKey: ["items"] });
  qc.invalidateQueries({ queryKey: ["warehouses"] });
  qc.invalidateQueries({ queryKey: ["dealers"] });
}

export function useCreateDealerReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: distributionApi.createDealerReturn,
    onSuccess: (res) => {
      invalidateAll(qc);
      const n = res.entries.length;
      toast.success(
        n <= 1
          ? `Return raised — ${res.entries[0]?.name ?? "pending review"}`
          : `Return raised — ${n} entries pending review`,
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useAcceptDealerReturn() {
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
    }) => distributionApi.acceptDealerReturn(id, mode ?? "scrap", note),
    onSuccess: (_d, { mode }) => {
      invalidateAll(qc);
      toast.success(
        mode === "replace"
          ? "Return accepted — damaged scrapped, replacement allocated"
          : "Return accepted — stock updated",
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRejectDealerReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      distributionApi.rejectDealerReturn(id, note),
    onSuccess: () => {
      invalidateAll(qc);
      toast.success("Return rejected");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
