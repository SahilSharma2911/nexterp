import { api } from "@/lib/axios";
import type { ListQuery, ListResponse } from "@/lib/api-list";
import type {
  StorageBin,
  StorageBinFormValues,
  StorageBinOption,
} from "./schema";

export async function fetchStorageBins(
  params: ListQuery & { rackId?: string; warehouseId?: string },
) {
  const { data } = await api.get<ListResponse<StorageBin>>("/storage-bins", {
    params,
  });
  return data;
}

export async function fetchStorageBinOptions(filters?: {
  rackId?: string;
  warehouseId?: string;
}) {
  const { data } = await api.get<StorageBinOption[]>("/storage-bins/options", {
    params: filters ?? {},
  });
  return data;
}

export async function fetchStorageBin(id: string) {
  const { data } = await api.get<StorageBin>(`/storage-bins/${id}`);
  return data;
}

export async function createStorageBin(values: StorageBinFormValues) {
  const { data } = await api.post<StorageBin>("/storage-bins", values);
  return data;
}

export async function updateStorageBin(
  id: string,
  values: StorageBinFormValues,
) {
  const { data } = await api.patch<StorageBin>(`/storage-bins/${id}`, values);
  return data;
}

export async function deleteStorageBin(id: string) {
  await api.delete(`/storage-bins/${id}`);
}
