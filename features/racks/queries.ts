"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import type { ListQuery } from "@/lib/api-list";
import * as racksApi from "./api";
import type { RackFormValues } from "./schema";

export const rackKeys = {
  all: ["racks"] as const,
  lists: () => [...rackKeys.all, "list"] as const,
  list: (params: ListQuery & { warehouseId?: string }) =>
    [...rackKeys.lists(), params] as const,
  detail: (id: string) => [...rackKeys.all, "detail", id] as const,
  options: (warehouseId?: string) =>
    [...rackKeys.all, "options", warehouseId ?? "all"] as const,
};

export function useRacks(params: ListQuery & { warehouseId?: string }) {
  return useQuery({
    queryKey: rackKeys.list(params),
    queryFn: () => racksApi.fetchRacks(params),
    placeholderData: keepPreviousData,
  });
}

export function useRackOptions(warehouseId?: string) {
  return useQuery({
    queryKey: rackKeys.options(warehouseId),
    queryFn: () => racksApi.fetchRackOptions(warehouseId),
    staleTime: 60_000,
  });
}

export function useRack(id?: string) {
  return useQuery({
    queryKey: rackKeys.detail(id ?? ""),
    queryFn: () => racksApi.fetchRack(id as string),
    enabled: !!id,
  });
}

export function useCreateRack() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: RackFormValues) => racksApi.createRack(values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: rackKeys.all });
      toast.success("Rack created");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateRack() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: RackFormValues }) =>
      racksApi.updateRack(id, values),
    onSuccess: (row) => {
      qc.invalidateQueries({ queryKey: rackKeys.all });
      qc.setQueryData(rackKeys.detail(row.id), row);
      toast.success("Rack updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteRack() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => racksApi.deleteRack(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: rackKeys.all });
      toast.success("Rack deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
