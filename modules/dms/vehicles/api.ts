import { api } from "@/lib/axios";
import type { ListQuery, ListResponse } from "@/lib/api-list";
import type {
  Vehicle,
  VehicleAnalytics,
  VehicleFormValues,
  VehicleOption,
  VehicleRelated,
} from "./schema";

export type VehiclesQuery = ListQuery & {
  status: string;
  dealer?: string;
  itemId?: string;
  batch?: string;
};

export async function fetchVehicles(params: VehiclesQuery) {
  const { data } = await api.get<ListResponse<Vehicle>>("/vehicles", { params });
  return data;
}

export async function fetchVehicleOptions(scope?: "warranty" | "covered") {
  const { data } = await api.get<VehicleOption[]>("/vehicles/options", {
    params: scope ? { scope } : undefined,
  });
  return data;
}

export async function fetchVehicleAnalytics() {
  const { data } = await api.get<VehicleAnalytics>("/vehicles/analytics");
  return data;
}

export async function fetchVehicle(id: string) {
  const { data } = await api.get<Vehicle>(`/vehicles/${id}`);
  return data;
}

export async function fetchVehicleRelated(id: string) {
  const { data } = await api.get<VehicleRelated>(`/vehicles/${id}/related`);
  return data;
}

export async function createVehicle(values: VehicleFormValues) {
  const { data } = await api.post<Vehicle>("/vehicles", values);
  return data;
}

export async function updateVehicle(id: string, values: VehicleFormValues) {
  const { data } = await api.patch<Vehicle>(`/vehicles/${id}`, values);
  return data;
}

export async function deleteVehicle(id: string) {
  await api.delete(`/vehicles/${id}`);
}
