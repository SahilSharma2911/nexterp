import { api } from "@/lib/axios";
import type {
  AllocationAnalytics,
  AllocationDetail,
  AllocationFormValues,
  AllocationRow,
  AllocationTarget,
  DistributionOverview,
  ManufacturingRequestRow,
  MaterialRequestFormValues,
  ProcurementRequestRow,
  ReturnFormValues,
  ReturnRow,
} from "./schema";

export async function fetchDistributionOverview(): Promise<DistributionOverview> {
  const { data } = await api.get<DistributionOverview>("/allocations/overview");
  return data;
}

export async function fetchReturns(): Promise<ReturnRow[]> {
  const { data } = await api.get<ReturnRow[]>("/allocations/returns");
  return data;
}

export async function createReturn(
  values: ReturnFormValues,
): Promise<{ entries: { id: string; name: string }[] }> {
  const { data } = await api.post<{ entries: { id: string; name: string }[] }>(
    "/allocations/returns",
    values,
  );
  return data;
}

export async function acceptReturn(
  id: string,
  mode: "scrap" | "replace" = "scrap",
  note?: string,
) {
  await api.post(`/allocations/returns/${id}/accept`, { mode, note });
}

export async function rejectReturn(id: string, note?: string) {
  await api.post(`/allocations/returns/${id}/reject`, { note });
}

export async function fetchProcurementRequests(): Promise<ProcurementRequestRow[]> {
  const { data } = await api.get<ProcurementRequestRow[]>("/allocations/requisitions");
  return data;
}

export async function createMaterialRequest(
  values: MaterialRequestFormValues,
): Promise<{ id: string; name: string; itemCount: number }> {
  const { data } = await api.post<{ id: string; name: string; itemCount: number }>(
    "/allocations/requisitions",
    values,
  );
  return data;
}

export async function fetchAllocations(): Promise<AllocationRow[]> {
  const { data } = await api.get<AllocationRow[]>("/allocations");
  return data;
}

export async function fetchManufacturingRequests(): Promise<ManufacturingRequestRow[]> {
  const { data } = await api.get<ManufacturingRequestRow[]>("/allocations/requests");
  return data;
}

export async function fetchAllocationAnalytics(): Promise<AllocationAnalytics> {
  const { data } = await api.get<AllocationAnalytics>("/allocations/analytics");
  return data;
}

export async function fetchAllocation(id: string): Promise<AllocationDetail> {
  const { data } = await api.get<AllocationDetail>(`/allocations/${id}`);
  return data;
}

export async function fetchAllocationTargets(
  mine = false,
): Promise<AllocationTarget[]> {
  const { data } = await api.get<AllocationTarget[]>("/allocations/targets", {
    params: mine ? { mine: 1 } : undefined,
  });
  return data;
}

export async function createAllocation(
  values: AllocationFormValues,
): Promise<{ entries: { id: string; name: string }[] }> {
  const { data } = await api.post<{ entries: { id: string; name: string }[] }>(
    "/allocations",
    values,
  );
  return data;
}
