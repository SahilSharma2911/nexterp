import { api } from "@/lib/axios";
import type { ListQuery, ListResponse } from "@/lib/api-list";
import type {
  WarrantyPlan,
  WarrantyPlanFormValues,
  WarrantyPlanOption,
} from "./schema";

export type WarrantyPlansQuery = ListQuery & { active?: string };

export async function fetchWarrantyPlans(params: WarrantyPlansQuery) {
  const { data } = await api.get<ListResponse<WarrantyPlan>>("/warranty-plans", {
    params,
  });
  return data;
}

export async function fetchWarrantyPlanOptions() {
  const { data } = await api.get<WarrantyPlanOption[]>("/warranty-plans/options");
  return data;
}

export async function fetchWarrantyPlan(id: string) {
  const { data } = await api.get<WarrantyPlan>(`/warranty-plans/${id}`);
  return data;
}

export async function createWarrantyPlan(values: WarrantyPlanFormValues) {
  const { data } = await api.post<WarrantyPlan>("/warranty-plans", values);
  return data;
}

export async function updateWarrantyPlan(
  id: string,
  values: WarrantyPlanFormValues,
) {
  const { data } = await api.patch<WarrantyPlan>(`/warranty-plans/${id}`, values);
  return data;
}

export async function deleteWarrantyPlan(id: string) {
  await api.delete(`/warranty-plans/${id}`);
}
