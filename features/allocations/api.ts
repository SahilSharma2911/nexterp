import { api } from "@/lib/axios";
import type {
  AllocationFormValues,
  AllocationRow,
  AllocationTarget,
} from "./schema";

export async function fetchAllocations(): Promise<AllocationRow[]> {
  const { data } = await api.get<AllocationRow[]>("/allocations");
  return data;
}

export async function fetchAllocationTargets(): Promise<AllocationTarget[]> {
  const { data } = await api.get<AllocationTarget[]>("/allocations/targets");
  return data;
}

export async function createAllocation(
  values: AllocationFormValues,
): Promise<{ id: string; name: string }> {
  const { data } = await api.post<{ id: string; name: string }>(
    "/allocations",
    values,
  );
  return data;
}
