import { api } from "@/lib/axios";
import type {
  AllocateValues,
  DeliverValues,
  DispatchValues,
  PdiValues,
  VehicleAccessoryValues,
  VehicleLifecycle,
  VehicleScanResult,
} from "./lifecycle-schema";

export async function fetchLifecycle(id: string) {
  const { data } = await api.get<VehicleLifecycle>(`/vehicles/${id}/timeline`);
  return data;
}

export async function fetchVehicleByVin(code: string) {
  const { data } = await api.get<VehicleScanResult | null>("/vehicles/by-vin", {
    params: { code },
  });
  return data;
}

export async function allocate(id: string, values: AllocateValues) {
  await api.post(`/vehicles/${id}/allocate`, values);
}
export async function dispatch(id: string, values: DispatchValues) {
  await api.post(`/vehicles/${id}/dispatch`, values);
}
export async function receiveAtDealer(id: string, note?: string) {
  await api.post(`/vehicles/${id}/receive`, { note });
}
export async function forwardToDealer(
  id: string,
  values: { dealerId: string; note?: string },
) {
  await api.post(`/vehicles/${id}/forward`, values);
}
export async function runPdi(id: string, values: PdiValues) {
  const { data } = await api.post<{ ok: boolean; result: "PASS" | "FAIL" }>(
    `/vehicles/${id}/pdi`,
    values,
  );
  return data;
}
export async function deliver(id: string, values: DeliverValues) {
  await api.post(`/vehicles/${id}/deliver`, values);
}
export async function addAccessory(id: string, values: VehicleAccessoryValues) {
  await api.post(`/vehicles/${id}/accessories`, values);
}
export async function removeAccessory(id: string, accId: string) {
  await api.delete(`/vehicles/${id}/accessories/${accId}`);
}
