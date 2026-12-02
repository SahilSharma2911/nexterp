import { api } from "@/lib/axios";
import type { ListQuery, ListResponse } from "@/lib/api-list";
import type {
  CreatePdiValues,
  DefectValues,
  PdiAnalytics,
  PdiDetail,
  PdiDetailsValues,
  PdiListItem,
  SetSignoffValues,
  UpdateDefectValues,
  UpdateItemValues,
} from "./schema";

export type PdiQuery = ListQuery & { status: string; vehicle?: string };

export async function fetchPdis(params: PdiQuery) {
  const { data } = await api.get<ListResponse<PdiListItem>>("/pdi", { params });
  return data;
}

export async function fetchPdi(id: string) {
  const { data } = await api.get<PdiDetail>(`/pdi/${id}`);
  return data;
}

export async function fetchPdiAnalytics() {
  const { data } = await api.get<PdiAnalytics>("/pdi/analytics");
  return data;
}

export async function createPdi(values: CreatePdiValues) {
  const { data } = await api.post<{ id: string; name: string }>("/pdi", values);
  return data;
}

export async function updatePdiDetails(id: string, values: PdiDetailsValues) {
  const { data } = await api.patch<{ id: string }>(`/pdi/${id}`, values);
  return data;
}

export async function deletePdi(id: string) {
  await api.delete(`/pdi/${id}`);
}

export async function cancelPdi(id: string) {
  await api.post(`/pdi/${id}/cancel`);
}

export async function updatePdiItem(
  pdiId: string,
  itemId: string,
  values: UpdateItemValues,
) {
  await api.patch(`/pdi/${pdiId}/items/${itemId}`, values);
}

export async function setPdiSignoff(pdiId: string, values: SetSignoffValues) {
  await api.post(`/pdi/${pdiId}/signoff`, values);
}

export async function addPdiPhoto(
  pdiId: string,
  values: { url: string; caption?: string },
) {
  const { data } = await api.post<{ id: string }>(
    `/pdi/${pdiId}/photos`,
    values,
  );
  return data;
}

export async function removePdiPhoto(pdiId: string, photoId: string) {
  await api.delete(`/pdi/${pdiId}/photos/${photoId}`);
}

export async function addPdiDefect(pdiId: string, values: DefectValues) {
  const { data } = await api.post<{ id: string }>(
    `/pdi/${pdiId}/defects`,
    values,
  );
  return data;
}

export async function updatePdiDefect(
  pdiId: string,
  defectId: string,
  values: UpdateDefectValues,
) {
  await api.patch(`/pdi/${pdiId}/defects/${defectId}`, values);
}

export async function removePdiDefect(pdiId: string, defectId: string) {
  await api.delete(`/pdi/${pdiId}/defects/${defectId}`);
}
