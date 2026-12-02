import { api } from "@/lib/axios";
import type {
  AddHandoverPhotoValues,
  CreateHandoverValues,
  HandoverDetailsValues,
  HandoverRead,
  SignHandoverValues,
  UpdateHandoverItemValues,
} from "./schema";

export async function fetchVehicleHandover(vehicleId: string) {
  const { data } = await api.get<HandoverRead | null>(
    `/vehicles/${vehicleId}/handover`,
  );
  return data;
}

export async function createHandover(
  vehicleId: string,
  values: CreateHandoverValues,
) {
  const { data } = await api.post<{ id: string; name: string }>(
    `/vehicles/${vehicleId}/handover`,
    values,
  );
  return data;
}

export async function updateHandover(id: string, values: HandoverDetailsValues) {
  const { data } = await api.patch<{ id: string }>(`/handover/${id}`, values);
  return data;
}

export async function deleteHandover(id: string) {
  await api.delete(`/handover/${id}`);
}

export async function cancelHandover(id: string) {
  await api.post(`/handover/${id}/cancel`);
}

export async function completeHandover(id: string) {
  await api.post(`/handover/${id}/complete`);
}

export async function updateHandoverItem(
  id: string,
  itemId: string,
  values: UpdateHandoverItemValues,
) {
  await api.patch(`/handover/${id}/items/${itemId}`, values);
}

export async function signHandover(id: string, values: SignHandoverValues) {
  await api.post(`/handover/${id}/sign`, values);
}

export async function revokeHandoverSignoff(id: string) {
  await api.delete(`/handover/${id}/sign`);
}

export async function addHandoverPhoto(
  id: string,
  values: AddHandoverPhotoValues,
) {
  const { data } = await api.post<{ id: string }>(
    `/handover/${id}/photos`,
    values,
  );
  return data;
}

export async function removeHandoverPhoto(id: string, photoId: string) {
  await api.delete(`/handover/${id}/photos/${photoId}`);
}
