import { api } from "@/lib/axios";
import type { ListQuery, ListResponse } from "@/lib/api-list";
import type {
  PurchaseOrderDetail,
  PurchaseOrderFormValues,
  PurchaseOrderListItem,
  PurchaseOrderPrefill,
} from "./schema";

export type PurchaseOrdersQuery = ListQuery & {
  status?: string;
  approvalStatus?: string;
  report?: string;
};

export async function fetchPurchaseOrderByBarcode(code: string) {
  const { data } = await api.get<{
    id: string;
    name: string;
    status: string;
  } | null>("/purchase-orders/by-barcode", { params: { code } });
  return data;
}

export async function fetchPurchaseOrders(params: PurchaseOrdersQuery) {
  const { data } = await api.get<ListResponse<PurchaseOrderListItem>>(
    "/purchase-orders",
    { params },
  );
  return data;
}

export async function fetchPurchaseOrder(id: string) {
  const { data } = await api.get<PurchaseOrderDetail>(`/purchase-orders/${id}`);
  return data;
}

export async function fetchPurchaseOrderPrefill(id: string) {
  const { data } = await api.get<PurchaseOrderPrefill>(
    `/purchase-orders/${id}/prefill`,
  );
  return data;
}

export async function createPurchaseOrder(values: PurchaseOrderFormValues) {
  const { data } = await api.post<{ id: string; name: string }>(
    "/purchase-orders",
    values,
  );
  return data;
}

export async function updatePurchaseOrder(
  id: string,
  values: PurchaseOrderFormValues,
) {
  const { data } = await api.patch<{ id: string; name: string }>(
    `/purchase-orders/${id}`,
    values,
  );
  return data;
}

export async function deletePurchaseOrder(id: string) {
  await api.delete(`/purchase-orders/${id}`);
}

export async function submitPurchaseOrder(id: string) {
  await api.post(`/purchase-orders/${id}/submit`);
}

export async function approvePurchaseOrder(id: string) {
  await api.post(`/purchase-orders/${id}/approve`);
}

export async function rejectPurchaseOrder(id: string, reason?: string) {
  await api.post(`/purchase-orders/${id}/reject`, { reason });
}

export async function revisePurchaseOrder(
  id: string,
  values: PurchaseOrderFormValues,
  note?: string,
) {
  await api.post(`/purchase-orders/${id}/revise`, { values, note });
}

export async function closePurchaseOrder(id: string) {
  await api.post(`/purchase-orders/${id}/close`);
}

export async function cancelPurchaseOrder(id: string) {
  await api.post(`/purchase-orders/${id}/cancel`);
}
