import { api } from "@/lib/axios";
import type {
  PdiChecklistItemValues,
  PdiChecklistRow,
  PdiChecklistUpdateValues,
} from "./schema";

export async function fetchPdiChecklist() {
  const { data } = await api.get<PdiChecklistRow[]>("/settings/pdi-checklist");
  return data;
}

export async function createPdiChecklistItem(values: PdiChecklistItemValues) {
  const { data } = await api.post<PdiChecklistRow>("/settings/pdi-checklist", values);
  return data;
}

export async function updatePdiChecklistItem(id: string, values: PdiChecklistUpdateValues) {
  const { data } = await api.patch<PdiChecklistRow>(`/settings/pdi-checklist/${id}`, values);
  return data;
}

export async function deletePdiChecklistItem(id: string) {
  await api.delete(`/settings/pdi-checklist/${id}`);
}
