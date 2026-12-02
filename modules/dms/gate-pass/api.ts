import { api } from "@/lib/axios";
import type {
  AddGpPhotoValues,
  ArriveValues,
  GatePassDetailsValues,
  GatePassRead,
  UpdateGpItemValues,
} from "./schema";

export async function fetchVehicleGatePasses(vehicleId: string) {
  const { data } = await api.get<GatePassRead[]>(
    `/vehicles/${vehicleId}/gate-pass`,
  );
  return data;
}

export async function createGatePass(
  vehicleId: string,
  values: GatePassDetailsValues,
) {
  const { data } = await api.post<{ id: string; name: string }>(
    `/vehicles/${vehicleId}/gate-pass`,
    values,
  );
  return data;
}

export async function updateGatePass(id: string, values: GatePassDetailsValues) {
  const { data } = await api.patch<{ id: string }>(`/gate-pass/${id}`, values);
  return data;
}

export async function deleteGatePass(id: string) {
  await api.delete(`/gate-pass/${id}`);
}

export async function cancelGatePass(id: string) {
  await api.post(`/gate-pass/${id}/cancel`);
}

export async function arriveGatePass(id: string, values: ArriveValues) {
  await api.post(`/gate-pass/${id}/arrive`, values);
}

export async function updateGatePassItem(
  id: string,
  itemId: string,
  values: UpdateGpItemValues,
) {
  await api.patch(`/gate-pass/${id}/items/${itemId}`, values);
}

export async function addGatePassPhoto(id: string, values: AddGpPhotoValues) {
  const { data } = await api.post<{ id: string }>(
    `/gate-pass/${id}/photos`,
    values,
  );
  return data;
}

export async function removeGatePassPhoto(id: string, photoId: string) {
  await api.delete(`/gate-pass/${id}/photos/${photoId}`);
}
