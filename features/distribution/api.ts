import { api } from "@/lib/axios";
import type {
  DealerAllocationRow,
  DealerDistributionOverview,
  DealerReturnDetail,
  DealerReturnFormValues,
  DealerReturnRow,
} from "./schema";

export async function fetchDealerOverview(): Promise<DealerDistributionOverview> {
  const { data } = await api.get<DealerDistributionOverview>(
    "/dealer-distribution/overview",
  );
  return data;
}

export async function fetchDealerAllocations(): Promise<DealerAllocationRow[]> {
  const { data } = await api.get<DealerAllocationRow[]>("/dealer-allocations");
  return data;
}

export async function fetchDealerReturns(): Promise<DealerReturnRow[]> {
  const { data } = await api.get<DealerReturnRow[]>("/dealer-returns");
  return data;
}

export async function fetchDealerReturn(id: string): Promise<DealerReturnDetail> {
  const { data } = await api.get<DealerReturnDetail>(`/dealer-returns/${id}`);
  return data;
}

export async function createDealerReturn(
  values: DealerReturnFormValues,
): Promise<{ entries: { id: string; name: string }[] }> {
  const { data } = await api.post<{ entries: { id: string; name: string }[] }>(
    "/dealer-returns",
    values,
  );
  return data;
}

export async function acceptDealerReturn(
  id: string,
  mode: "scrap" | "replace" = "scrap",
  note?: string,
) {
  await api.post(`/dealer-returns/${id}/accept`, { mode, note });
}

export async function rejectDealerReturn(id: string, note?: string) {
  await api.post(`/dealer-returns/${id}/reject`, { note });
}
