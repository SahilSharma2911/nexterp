"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import type { ListQuery } from "@/lib/api-list";
import * as binsApi from "./api";
import type { StorageBinFormValues } from "./schema";

export const storageBinKeys = {
  all: ["storage-bins"] as const,
  lists: () => [...storageBinKeys.all, "list"] as const,
  list: (params: ListQuery & { rackId?: string; warehouseId?: string }) =>
    [...storageBinKeys.lists(), params] as const,
  detail: (id: string) => [...storageBinKeys.all, "detail", id] as const,
  options: (filters?: { rackId?: string; warehouseId?: string }) =>
    [...storageBinKeys.all, "options", filters ?? {}] as const,
};

export function useStorageBins(
  params: ListQuery & { rackId?: string; warehouseId?: string },
) {
  return useQuery({
    queryKey: storageBinKeys.list(params),
    queryFn: () => binsApi.fetchStorageBins(params),
    placeholderData: keepPreviousData,
  });
}

export function useStorageBinOptions(filters?: {
  rackId?: string;
  warehouseId?: string;
}) {
  return useQuery({
    queryKey: storageBinKeys.options(filters),
    queryFn: () => binsApi.fetchStorageBinOptions(filters),
    staleTime: 60_000,
  });
}

export function useStorageBin(id?: string) {
  return useQuery({
    queryKey: storageBinKeys.detail(id ?? ""),
    queryFn: () => binsApi.fetchStorageBin(id as string),
    enabled: !!id,
  });
}

export function useCreateStorageBin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: StorageBinFormValues) =>
      binsApi.createStorageBin(values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: storageBinKeys.all });
      toast.success("Bin created");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateStorageBin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      values,
    }: {
      id: string;
      values: StorageBinFormValues;
    }) => binsApi.updateStorageBin(id, values),
    onSuccess: (row) => {
      qc.invalidateQueries({ queryKey: storageBinKeys.all });
      qc.setQueryData(storageBinKeys.detail(row.id), row);
      toast.success("Bin updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteStorageBin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => binsApi.deleteStorageBin(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: storageBinKeys.all });
      toast.success("Bin deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
