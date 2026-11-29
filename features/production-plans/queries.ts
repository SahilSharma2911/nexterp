"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import type { ListQuery } from "@/lib/api-list";
import * as plansApi from "./api";
import type { PlanFormValues } from "./schema";

export const planKeys = {
  all: ["production-plans"] as const,
  list: (p: ListQuery) => [...planKeys.all, "list", p] as const,
  detail: (id: string) => [...planKeys.all, "detail", id] as const,
};

export function usePlans(params: ListQuery) {
  return useQuery({
    queryKey: planKeys.list(params),
    queryFn: () => plansApi.fetchPlans(params),
    placeholderData: keepPreviousData,
  });
}

export function usePlan(id?: string) {
  return useQuery({
    queryKey: planKeys.detail(id ?? ""),
    queryFn: () => plansApi.fetchPlan(id as string),
    enabled: !!id,
  });
}

export function useCreatePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: PlanFormValues) => plansApi.createPlan(values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: planKeys.all });
      toast.success("Production plan created");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdatePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: PlanFormValues }) =>
      plansApi.updatePlan(id, values),
    onSuccess: (row) => {
      qc.invalidateQueries({ queryKey: planKeys.all });
      qc.invalidateQueries({ queryKey: planKeys.detail(row.id) });
      toast.success("Plan updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeletePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => plansApi.deletePlan(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: planKeys.all });
      toast.success("Plan deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useGeneratePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => plansApi.generatePlan(id),
    onSuccess: (res, id) => {
      qc.invalidateQueries({ queryKey: planKeys.all });
      qc.invalidateQueries({ queryKey: planKeys.detail(id) });
      if (res.created > 0) toast.success(`${res.created} work order(s) generated`);
      if (res.errors.length) toast.warning(`${res.errors.length} line(s) skipped`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useCancelPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => plansApi.cancelPlan(id),
    onSuccess: (_d, id) => {
      qc.invalidateQueries({ queryKey: planKeys.all });
      qc.invalidateQueries({ queryKey: planKeys.detail(id) });
      toast.success("Plan cancelled");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
