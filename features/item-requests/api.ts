import { api } from "@/lib/axios";
import type {
  ItemRequest,
  ItemRequestAnalytics,
  ItemRequestDecision,
  ItemRequestFormValues,
  ItemRequestListItem,
} from "./schema";

export type ItemRequestsQuery = { status?: string; channel?: string; q?: string };

export async function fetchItemRequests(params: ItemRequestsQuery) {
  const { data } = await api.get<ItemRequestListItem[]>("/item-requests", { params });
  return data;
}

export async function fetchItemRequest(id: string) {
  const { data } = await api.get<ItemRequest>(`/item-requests/${id}`);
  return data;
}

export async function fetchItemRequestAnalytics() {
  const { data } = await api.get<ItemRequestAnalytics>("/item-requests/analytics");
  return data;
}

export async function createItemRequest(values: ItemRequestFormValues) {
  const { data } = await api.post<ItemRequest>("/item-requests", values);
  return data;
}

export async function approveItemRequest(id: string, decision: ItemRequestDecision) {
  const { data } = await api.post<ItemRequest>(`/item-requests/${id}/approve`, decision);
  return data;
}

export async function rejectItemRequest(id: string, reason: string) {
  const { data } = await api.post<ItemRequest>(`/item-requests/${id}/reject`, { reason });
  return data;
}

export async function cancelItemRequest(id: string) {
  const { data } = await api.post<ItemRequest>(`/item-requests/${id}/cancel`);
  return data;
}

export async function fulfilItemRequest(id: string, note?: string) {
  const { data } = await api.post<ItemRequest>(`/item-requests/${id}/fulfil`, {
    note,
  });
  return data;
}

export async function setItemRequestParty(
  id: string,
  values: { customerId?: string | null; targetWarehouseId?: string | null },
) {
  const { data } = await api.patch<ItemRequest>(`/item-requests/${id}`, values);
  return data;
}
