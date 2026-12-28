"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import * as reqApi from "./api";
import type { ItemRequestDecision, ItemRequestFormValues } from "./schema";

export const itemRequestKeys = {
  all: ["item-requests"] as const,
  list: (p: reqApi.ItemRequestsQuery) => [...itemRequestKeys.all, "list", p] as const,
  detail: (id: string) => [...itemRequestKeys.all, "detail", id] as const,
};

export function useItemRequests(params: reqApi.ItemRequestsQuery) {
  return useQuery({
    queryKey: itemRequestKeys.list(params),
    queryFn: () => reqApi.fetchItemRequests(params),
    placeholderData: keepPreviousData,
  });
}

export function useItemRequest(id: string) {
  return useQuery({
    queryKey: itemRequestKeys.detail(id),
    queryFn: () => reqApi.fetchItemRequest(id),
  });
}

export function useItemRequestAnalytics() {
  return useQuery({
    queryKey: [...itemRequestKeys.all, "analytics"] as const,
    queryFn: () => reqApi.fetchItemRequestAnalytics(),
  });
}

function useAction<T>(fn: (v: T) => Promise<unknown>, done: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      // Stock availability changes too — refresh items / reservations.
      qc.invalidateQueries({ queryKey: itemRequestKeys.all });
      qc.invalidateQueries({ queryKey: ["items"] });
      qc.invalidateQueries({ queryKey: ["reservations"] });
      toast.success(done);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useCreateItemRequest() {
  return useAction((v: ItemRequestFormValues) => reqApi.createItemRequest(v), "Request raised");
}
export function useApproveItemRequest(id: string) {
  return useAction(
    (d: ItemRequestDecision) => reqApi.approveItemRequest(id, d),
    "Approved — stock reserved",
  );
}
export function useRejectItemRequest(id: string) {
  return useAction((reason: string) => reqApi.rejectItemRequest(id, reason), "Request rejected");
}
export function useCancelItemRequest(id: string) {
  return useAction(() => reqApi.cancelItemRequest(id), "Request cancelled");
}
export function useFulfilItemRequest(id: string) {
  return useAction(
    (note?: string) => reqApi.fulfilItemRequest(id, note),
    "Fulfilled — stock moved",
  );
}
export function useSetItemRequestParty(id: string) {
  return useAction(
    (v: { customerId?: string | null; targetWarehouseId?: string | null }) =>
      reqApi.setItemRequestParty(id, v),
    "Updated",
  );
}
