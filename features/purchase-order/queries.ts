"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { APPROVER_LABELS } from "@/lib/permissions";
import * as poApi from "./api";
import type { PurchaseOrderFormValues } from "./schema";

export const purchaseOrderKeys = {
  all: ["purchase-orders"] as const,
  lists: () => [...purchaseOrderKeys.all, "list"] as const,
  list: (params: poApi.PurchaseOrdersQuery) =>
    [...purchaseOrderKeys.lists(), params] as const,
  detail: (id: string) => [...purchaseOrderKeys.all, "detail", id] as const,
};

export function usePurchaseOrders(params: poApi.PurchaseOrdersQuery) {
  return useQuery({
    queryKey: purchaseOrderKeys.list(params),
    queryFn: () => poApi.fetchPurchaseOrders(params),
    placeholderData: keepPreviousData,
  });
}

export function usePurchaseOrder(id?: string) {
  return useQuery({
    queryKey: purchaseOrderKeys.detail(id ?? ""),
    queryFn: () => poApi.fetchPurchaseOrder(id as string),
    enabled: !!id,
  });
}

export function usePurchaseOrderPrefill(id?: string) {
  return useQuery({
    queryKey: [...purchaseOrderKeys.all, "prefill", id ?? ""] as const,
    queryFn: () => poApi.fetchPurchaseOrderPrefill(id as string),
    enabled: !!id,
  });
}

export function useCreatePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: PurchaseOrderFormValues) =>
      poApi.createPurchaseOrder(values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: purchaseOrderKeys.all });
      toast.success("Purchase Order created");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdatePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: PurchaseOrderFormValues }) =>
      poApi.updatePurchaseOrder(id, values),
    onSuccess: (row) => {
      qc.invalidateQueries({ queryKey: purchaseOrderKeys.all });
      qc.invalidateQueries({ queryKey: purchaseOrderKeys.detail(row.id) });
      toast.success("Purchase Order updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeletePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => poApi.deletePurchaseOrder(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: purchaseOrderKeys.all });
      toast.success("Purchase Order deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSubmitPurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => poApi.submitPurchaseOrder(id),
    onSuccess: (_d, id) => {
      qc.invalidateQueries({ queryKey: purchaseOrderKeys.all });
      qc.invalidateQueries({ queryKey: purchaseOrderKeys.detail(id) });
      toast.success(`Sent for approval — awaiting ${APPROVER_LABELS.purchaseOrder}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useApprovePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => poApi.approvePurchaseOrder(id),
    onSuccess: (_d, id) => {
      qc.invalidateQueries({ queryKey: purchaseOrderKeys.all });
      qc.invalidateQueries({ queryKey: purchaseOrderKeys.detail(id) });
      toast.success("Purchase Order approved");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRejectPurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      poApi.rejectPurchaseOrder(id, reason),
    onSuccess: (_d, { id }) => {
      qc.invalidateQueries({ queryKey: purchaseOrderKeys.all });
      qc.invalidateQueries({ queryKey: purchaseOrderKeys.detail(id) });
      toast.success("Purchase Order rejected");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRevisePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      values,
      note,
    }: {
      id: string;
      values: PurchaseOrderFormValues;
      note?: string;
    }) => poApi.revisePurchaseOrder(id, values, note),
    onSuccess: (_d, { id }) => {
      qc.invalidateQueries({ queryKey: purchaseOrderKeys.all });
      qc.invalidateQueries({ queryKey: purchaseOrderKeys.detail(id) });
      toast.success("Purchase Order revised");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useClosePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => poApi.closePurchaseOrder(id),
    onSuccess: (_d, id) => {
      qc.invalidateQueries({ queryKey: purchaseOrderKeys.all });
      qc.invalidateQueries({ queryKey: purchaseOrderKeys.detail(id) });
      toast.success("Purchase Order closed");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useCancelPurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => poApi.cancelPurchaseOrder(id),
    onSuccess: (_d, id) => {
      qc.invalidateQueries({ queryKey: purchaseOrderKeys.all });
      qc.invalidateQueries({ queryKey: purchaseOrderKeys.detail(id) });
      toast.success("Purchase Order cancelled");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
