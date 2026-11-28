import { api } from "@/lib/axios";
import type { ListQuery, ListResponse } from "@/lib/api-list";
import type { Rack, RackFormValues, RackOption } from "./schema";

export async function fetchRacks(params: ListQuery & { warehouseId?: string }) {
  const { data } = await api.get<ListResponse<Rack>>("/racks", { params });
  return data;
}

export async function fetchRackOptions(warehouseId?: string) {
  const { data } = await api.get<RackOption[]>("/racks/options", {
    params: warehouseId ? { warehouseId } : {},
  });
  return data;
}

export async function fetchRack(id: string) {
  const { data } = await api.get<Rack>(`/racks/${id}`);
  return data;
}

export async function createRack(values: RackFormValues) {
  const { data } = await api.post<Rack>("/racks", values);
  return data;
}

export async function updateRack(id: string, values: RackFormValues) {
  const { data } = await api.patch<Rack>(`/racks/${id}`, values);
  return data;
}

export async function deleteRack(id: string) {
  await api.delete(`/racks/${id}`);
}
