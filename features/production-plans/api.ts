import { api } from "@/lib/axios";
import type { ListQuery, ListResponse } from "@/lib/api-list";
import type { PlanDetail, PlanFormValues, PlanListItem } from "./schema";

export async function fetchPlans(params: ListQuery) {
  const { data } = await api.get<ListResponse<PlanListItem>>(
    "/production-plans",
    { params },
  );
  return data;
}

export async function fetchPlan(id: string) {
  const { data } = await api.get<PlanDetail>(`/production-plans/${id}`);
  return data;
}

export async function createPlan(values: PlanFormValues) {
  const { data } = await api.post<{ id: string; name: string }>(
    "/production-plans",
    values,
  );
  return data;
}

export async function updatePlan(id: string, values: PlanFormValues) {
  const { data } = await api.patch<{ id: string; name: string }>(
    `/production-plans/${id}`,
    values,
  );
  return data;
}

export async function deletePlan(id: string) {
  await api.delete(`/production-plans/${id}`);
}

export async function generatePlan(id: string) {
  const { data } = await api.post<{ created: number; errors: string[] }>(
    `/production-plans/${id}/generate`,
  );
  return data;
}

export async function cancelPlan(id: string) {
  await api.post(`/production-plans/${id}/cancel`);
}
