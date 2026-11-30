"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import * as suppliersApi from "./api";
import type { SuppliersQuery } from "./api";
import type { SupplierFormValues } from "./schema";

export const supplierKeys = {
  all: ["suppliers"] as const,
  lists: () => [...supplierKeys.all, "list"] as const,
  list: (params: SuppliersQuery) => [...supplierKeys.lists(), params] as const,
  detail: (id: string) => [...supplierKeys.all, "detail", id] as const,
};

export function useSuppliers(params: SuppliersQuery) {
  return useQuery({
    queryKey: supplierKeys.list(params),
    queryFn: () => suppliersApi.fetchSuppliers(params),
    placeholderData: keepPreviousData,
  });
}

export function useSupplierOptions() {
  return useQuery({
    queryKey: [...supplierKeys.all, "options"] as const,
    queryFn: () => suppliersApi.fetchSupplierOptions(),
    staleTime: 5 * 60_000,
  });
}

export function useSupplier(id?: string) {
  return useQuery({
    queryKey: supplierKeys.detail(id ?? ""),
    queryFn: () => suppliersApi.fetchSupplier(id as string),
    enabled: !!id,
  });
}

export function useCreateSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: SupplierFormValues) =>
      suppliersApi.createSupplier(values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: supplierKeys.all });
      toast.success("Supplier created");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: SupplierFormValues }) =>
      suppliersApi.updateSupplier(id, values),
    onSuccess: (row) => {
      qc.invalidateQueries({ queryKey: supplierKeys.all });
      qc.setQueryData(supplierKeys.detail(row.id), row);
      toast.success("Supplier updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => suppliersApi.deleteSupplier(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: supplierKeys.all });
      toast.success("Supplier deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

function useSupplierAction(
  fn: (id: string) => Promise<void>,
  okMessage: string,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (_d, id) => {
      qc.invalidateQueries({ queryKey: supplierKeys.all });
      qc.invalidateQueries({ queryKey: supplierKeys.detail(id) });
      toast.success(okMessage);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export const useApproveSupplier = () =>
  useSupplierAction(suppliersApi.approveSupplier, "Supplier approved");
export const useSuspendSupplier = () =>
  useSupplierAction(suppliersApi.suspendSupplier, "Supplier suspended");
export const useReactivateSupplier = () =>
  useSupplierAction(suppliersApi.reactivateSupplier, "Supplier reactivated");

export function useRejectSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      suppliersApi.rejectSupplier(id, reason),
    onSuccess: (_d, { id }) => {
      qc.invalidateQueries({ queryKey: supplierKeys.all });
      qc.invalidateQueries({ queryKey: supplierKeys.detail(id) });
      toast.success("Supplier rejected");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSetSupplierBank() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, verified }: { id: string; verified: boolean }) =>
      suppliersApi.setSupplierBankVerified(id, verified),
    onSuccess: (_d, { id }) => {
      qc.invalidateQueries({ queryKey: supplierKeys.detail(id) });
      qc.invalidateQueries({ queryKey: supplierKeys.lists() });
      toast.success("Bank verification updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useAddSupplierDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      doc,
    }: {
      id: string;
      doc: { docType: string; fileName: string; fileUrl: string };
    }) => suppliersApi.addSupplierDocument(id, doc),
    onSuccess: (_d, { id }) => {
      qc.invalidateQueries({ queryKey: supplierKeys.detail(id) });
      toast.success("Document added");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRemoveSupplierDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, docId }: { id: string; docId: string }) =>
      suppliersApi.removeSupplierDocument(id, docId),
    onSuccess: (_d, { id }) => {
      qc.invalidateQueries({ queryKey: supplierKeys.detail(id) });
      toast.success("Document removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
