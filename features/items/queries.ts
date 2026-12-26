"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import * as itemsApi from "./api";
import type { ItemFormValues } from "./schema";
import type { ItemImportRow } from "./bulk-schema";

export const itemKeys = {
  all: ["items"] as const,
  lists: () => [...itemKeys.all, "list"] as const,
  list: (params: itemsApi.ItemsQuery) => [...itemKeys.lists(), params] as const,
  detail: (id: string) => [...itemKeys.all, "detail", id] as const,
};

export function useItems(params: itemsApi.ItemsQuery) {
  return useQuery({
    queryKey: itemKeys.list(params),
    queryFn: () => itemsApi.fetchItems(params),
    placeholderData: keepPreviousData,
  });
}

// role narrows the list to items valid for that picker ("bomOutput" → products
// only, "sell" → sellable, etc.). Omit for every-item behaviour.
export function useItemOptions(role?: string) {
  return useQuery({
    queryKey: [...itemKeys.all, "options", role ?? "all"] as const,
    queryFn: () => itemsApi.fetchItemOptions(role),
    staleTime: 5 * 60_000,
  });
}

export function useItemAnalytics(operationalType?: string) {
  return useQuery({
    queryKey: [...itemKeys.all, "analytics", operationalType ?? "all"] as const,
    queryFn: () => itemsApi.fetchItemAnalytics(operationalType),
    staleTime: 60_000,
  });
}

export function useItemGroupStats(group: string) {
  return useQuery({
    queryKey: [...itemKeys.all, "group-stats", group] as const,
    queryFn: () => itemsApi.fetchItemGroupStats(group),
    staleTime: 60_000,
  });
}

export function useItem(id?: string) {
  return useQuery({
    queryKey: itemKeys.detail(id ?? ""),
    queryFn: () => itemsApi.fetchItem(id as string),
    enabled: !!id,
  });
}

export function useItemInventory(id?: string) {
  return useQuery({
    queryKey: [...itemKeys.all, "inventory", id] as const,
    queryFn: () => itemsApi.fetchItemInventory(id!),
    enabled: !!id,
  });
}

export function useItemMovements(id: string | undefined, page: number, limit: number) {
  return useQuery({
    queryKey: [...itemKeys.all, "movements", id, page, limit] as const,
    queryFn: () => itemsApi.fetchItemMovements(id!, page, limit),
    enabled: !!id,
    placeholderData: keepPreviousData,
  });
}

export function useItemLabels(ids: string[]) {
  return useQuery({
    queryKey: [...itemKeys.all, "labels", ids.join(",")] as const,
    queryFn: () => itemsApi.fetchItemLabels(ids),
  });
}

export function useItemStock(id?: string) {
  return useQuery({
    queryKey: [...itemKeys.detail(id ?? ""), "stock"] as const,
    queryFn: () => itemsApi.fetchItemStock(id as string),
    enabled: !!id,
  });
}

export function useItemProductionTeams(id?: string) {
  return useQuery({
    queryKey: [...itemKeys.detail(id ?? ""), "production-teams"] as const,
    queryFn: () => itemsApi.fetchItemProductionTeams(id as string),
    enabled: !!id,
  });
}

export function useItemReservations(id?: string) {
  return useQuery({
    queryKey: [...itemKeys.detail(id ?? ""), "reservations"] as const,
    queryFn: () => itemsApi.fetchItemReservations(id as string),
    enabled: !!id,
  });
}

export function useItemHolds(id?: string) {
  return useQuery({
    queryKey: [...itemKeys.detail(id ?? ""), "holds"] as const,
    queryFn: () => itemsApi.fetchItemHolds(id as string),
    enabled: !!id,
  });
}

export function useHoldItemStock(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: {
      warehouseId: string;
      status: "QUALITY_INSPECTION" | "BLOCKED" | "DAMAGED" | "SCRAP";
      qty: number;
      reason?: string | null;
    }) => itemsApi.holdItemStock(id, values),
    onSuccess: () => qc.invalidateQueries({ queryKey: itemKeys.detail(id) }),
  });
}

export function useReleaseItemHold(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: {
      warehouseId: string;
      status:
        | "QUALITY_INSPECTION"
        | "BLOCKED"
        | "DAMAGED"
        | "SCRAP"
        | "IN_TRANSIT"
        | "WIP"
        | "UNRESTRICTED";
      qty: number;
      reason?: string | null;
    }) => itemsApi.releaseItemHold(id, values),
    onSuccess: () => qc.invalidateQueries({ queryKey: itemKeys.detail(id) }),
  });
}

export function useCreateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: ItemFormValues) => itemsApi.createItem(values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: itemKeys.all });
      toast.success("Item created");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: ItemFormValues }) =>
      itemsApi.updateItem(id, values),
    onSuccess: (item) => {
      qc.invalidateQueries({ queryKey: itemKeys.all });
      qc.setQueryData(itemKeys.detail(item.id), item);
      toast.success("Item updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSetItemImage(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (imageUrl: string | null) => itemsApi.setItemImage(id, imageUrl),
    onSuccess: (item) => {
      qc.invalidateQueries({ queryKey: itemKeys.all });
      qc.setQueryData(itemKeys.detail(item.id), item);
      toast.success(item.imageUrl ? "Image saved" : "Image removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => itemsApi.deleteItem(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: itemKeys.all });
      toast.success("Item deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useImportItems() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (rows: ItemImportRow[]) => itemsApi.importItems(rows),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: itemKeys.all });
      const parts = [];
      if (res.created) parts.push(`${res.created} created`);
      if (res.updated) parts.push(`${res.updated} updated`);
      if (parts.length) toast.success(`Items imported — ${parts.join(", ")}`);
      if (res.errors.length)
        toast.warning(`${res.errors.length} row(s) skipped`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useGenerateVariants() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => itemsApi.generateVariants(id),
    onSuccess: (res, id) => {
      qc.invalidateQueries({ queryKey: itemKeys.all });
      qc.invalidateQueries({ queryKey: itemKeys.detail(id) });
      if (res.created > 0) {
        toast.success(
          `Generated ${res.created} variant${res.created === 1 ? "" : "s"}` +
            (res.skipped ? ` · ${res.skipped} already existed` : ""),
        );
      } else {
        toast.info("No new variants — all combinations already exist");
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
