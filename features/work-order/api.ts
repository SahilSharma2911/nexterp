import { api } from "@/lib/axios";
import type { ListQuery, ListResponse } from "@/lib/api-list";
import type { ProductionOutput } from "@/lib/services/production-stats";
import type {
  WorkOrderDetail,
  WorkOrderFormValues,
  WorkOrderListItem,
} from "./schema";

export type WorkOrdersQuery = ListQuery & { status: string };

export async function fetchProductionOutput(granularity: "day" | "week") {
  const { data } = await api.get<ProductionOutput>("/production/output", {
    params: { granularity },
  });
  return data;
}

export async function fetchWorkOrders(params: WorkOrdersQuery) {
  const { data } = await api.get<ListResponse<WorkOrderListItem>>(
    "/work-orders",
    { params },
  );
  return data;
}

export async function fetchWorkOrder(id: string) {
  const { data } = await api.get<WorkOrderDetail>(`/work-orders/${id}`);
  return data;
}

export async function createWorkOrder(values: WorkOrderFormValues) {
  const { data } = await api.post<{ id: string; name: string }>(
    "/work-orders",
    values,
  );
  return data;
}

export async function finishWorkOrder(
  id: string,
  qty?: number,
  rejectedQty?: number,
) {
  await api.post(`/work-orders/${id}/finish`, {
    ...(qty != null ? { qty } : {}),
    ...(rejectedQty != null ? { rejectedQty } : {}),
  });
}

export type MatLine = { itemId: string; qty: number };

export async function consumeWorkOrderMaterials(id: string, lines: MatLine[]) {
  await api.post(`/work-orders/${id}/consume`, { lines });
}

export async function returnWorkOrderMaterials(id: string, lines: MatLine[]) {
  await api.post(`/work-orders/${id}/return`, { lines });
}

export async function scrapWorkOrderMaterials(id: string, lines: MatLine[]) {
  await api.post(`/work-orders/${id}/scrap`, { lines });
}

export async function releaseWorkOrder(id: string) {
  const { data } = await api.post<{
    reserved: number;
    shortages: { itemCode: string; needed: number; reserved: number }[];
  }>(`/work-orders/${id}/release`);
  return data;
}

export async function issueWorkOrderMaterials(
  id: string,
  lines?: { itemId: string; qty: number }[],
) {
  await api.post(`/work-orders/${id}/issue`, lines ? { lines } : {});
}

export async function receiveWorkOrderFG(
  id: string,
  qty?: number,
  rejectedQty?: number,
) {
  await api.post(`/work-orders/${id}/receive`, {
    ...(qty != null ? { qty } : {}),
    ...(rejectedQty != null ? { rejectedQty } : {}),
  });
}

export async function cancelWorkOrder(id: string) {
  await api.post(`/work-orders/${id}/cancel`);
}
