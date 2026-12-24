import { api } from "@/lib/axios";
import type {
  AllocationAnalytics,
  AllocationDetail,
  AllocationFormValues,
  AllocationRow,
  AllocationTarget,
  ManufacturingRequestRow,
} from "./schema";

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

export async function fetchAllocationTargets(): Promise<AllocationTarget[]> {
  const { data } = await api.get<AllocationTarget[]>("/allocations/targets");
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
