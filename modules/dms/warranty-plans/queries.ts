"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import * as plansApi from "./api";
import type { WarrantyPlanFormValues } from "./schema";

export const planKeys = {
  all: ["warranty-plans"] as const,
  lists: () => [...planKeys.all, "list"] as const,
  list: (params: plansApi.WarrantyPlansQuery) =>
    [...planKeys.lists(), params] as const,
  detail: (id: string) => [...planKeys.all, "detail", id] as const,
};

export function useWarrantyPlans(params: plansApi.WarrantyPlansQuery) {
  return useQuery({
    queryKey: planKeys.list(params),
    queryFn: () => plansApi.fetchWarrantyPlans(params),
    placeholderData: keepPreviousData,
  });
}

export function useWarrantyPlanOptions() {
  return useQuery({
    queryKey: [...planKeys.all, "options"] as const,
    queryFn: () => plansApi.fetchWarrantyPlanOptions(),
    staleTime: 5 * 60_000,
  });
}

export function useWarrantyPlan(id?: string) {
  return useQuery({
    queryKey: planKeys.detail(id ?? ""),
    queryFn: () => plansApi.fetchWarrantyPlan(id as string),
    enabled: !!id,
  });
}

export function useCreateWarrantyPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: WarrantyPlanFormValues) =>
      plansApi.createWarrantyPlan(values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: planKeys.lists() });
      toast.success("Warranty plan created");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateWarrantyPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: WarrantyPlanFormValues }) =>
      plansApi.updateWarrantyPlan(id, values),
    onSuccess: (_d, { id }) => {
      qc.invalidateQueries({ queryKey: planKeys.lists() });
      qc.invalidateQueries({ queryKey: planKeys.detail(id) });
      toast.success("Warranty plan updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteWarrantyPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => plansApi.deleteWarrantyPlan(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: planKeys.lists() });
      toast.success("Warranty plan deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
