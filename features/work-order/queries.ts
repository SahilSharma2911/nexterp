"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import * as woApi from "./api";
import type { WorkOrderFormValues } from "./schema";

export const workOrderKeys = {
  all: ["work-orders"] as const,
  lists: () => [...workOrderKeys.all, "list"] as const,
  list: (params: woApi.WorkOrdersQuery) =>
    [...workOrderKeys.lists(), params] as const,
  detail: (id: string) => [...workOrderKeys.all, "detail", id] as const,
};

export function useProductionOutput(granularity: "day" | "week") {
  return useQuery({
    queryKey: ["production-output", granularity] as const,
    queryFn: () => woApi.fetchProductionOutput(granularity),
  });
}

export function useWorkOrders(params: woApi.WorkOrdersQuery) {
  return useQuery({
    queryKey: workOrderKeys.list(params),
    queryFn: () => woApi.fetchWorkOrders(params),
    placeholderData: keepPreviousData,
  });
}

export function useWorkOrder(id?: string) {
  return useQuery({
    queryKey: workOrderKeys.detail(id ?? ""),
    queryFn: () => woApi.fetchWorkOrder(id as string),
    enabled: !!id,
  });
}

export function useCreateWorkOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: WorkOrderFormValues) => woApi.createWorkOrder(values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: workOrderKeys.all });
      toast.success("Work Order created");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useFinishWorkOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      qty,
      rejectedQty,
    }: {
      id: string;
      qty?: number;
      rejectedQty?: number;
    }) => woApi.finishWorkOrder(id, qty, rejectedQty),
    onSuccess: (_d, { id }) => {
      qc.invalidateQueries({ queryKey: workOrderKeys.all });
      qc.invalidateQueries({ queryKey: workOrderKeys.detail(id) });
      toast.success("Production posted — finished goods received");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useReleaseWorkOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => woApi.releaseWorkOrder(id),
    onSuccess: (res, id) => {
      qc.invalidateQueries({ queryKey: workOrderKeys.all });
      qc.invalidateQueries({ queryKey: workOrderKeys.detail(id) });
      if (res.shortages.length) {
        toast.warning(
          `Released with ${res.shortages.length} shortage(s) — not all components could be reserved`,
        );
      } else {
        toast.success("Components reserved");
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useIssueWorkOrderMaterials() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      lines,
    }: {
      id: string;
      lines?: { itemId: string; qty: number }[];
    }) => woApi.issueWorkOrderMaterials(id, lines),
    onSuccess: (_d, { id }) => {
      qc.invalidateQueries({ queryKey: workOrderKeys.all });
      qc.invalidateQueries({ queryKey: workOrderKeys.detail(id) });
      toast.success("Materials issued to production");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

function useMaterialAction(
  fn: (id: string, lines: woApi.MatLine[]) => Promise<void>,
  success: string,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, lines }: { id: string; lines: woApi.MatLine[] }) =>
      fn(id, lines),
    onSuccess: (_d, { id }) => {
      qc.invalidateQueries({ queryKey: workOrderKeys.all });
      qc.invalidateQueries({ queryKey: workOrderKeys.detail(id) });
      qc.invalidateQueries({ queryKey: ["items"] });
      toast.success(success);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export const useConsumeWorkOrderMaterials = () =>
  useMaterialAction(woApi.consumeWorkOrderMaterials, "Consumption recorded");
export const useReturnWorkOrderMaterials = () =>
  useMaterialAction(woApi.returnWorkOrderMaterials, "Material returned to stores");
export const useScrapWorkOrderMaterials = () =>
  useMaterialAction(woApi.scrapWorkOrderMaterials, "Scrap recorded");

export function useReceiveWorkOrderFG() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      qty,
      rejectedQty,
    }: {
      id: string;
      qty?: number;
      rejectedQty?: number;
    }) => woApi.receiveWorkOrderFG(id, qty, rejectedQty),
    onSuccess: (_d, { id }) => {
      qc.invalidateQueries({ queryKey: workOrderKeys.all });
      qc.invalidateQueries({ queryKey: workOrderKeys.detail(id) });
      toast.success("Inspection recorded · finished goods received");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useCancelWorkOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => woApi.cancelWorkOrder(id),
    onSuccess: (_d, id) => {
      qc.invalidateQueries({ queryKey: workOrderKeys.all });
      qc.invalidateQueries({ queryKey: workOrderKeys.detail(id) });
      toast.success("Work Order cancelled");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
