import { api } from "@/lib/axios";
import type { ListQuery, ListResponse } from "@/lib/api-list";
import type {
  DepartmentDetail,
  DepartmentFormValues,
  DepartmentListItem,
  DepartmentOption,
} from "./schema";

export async function fetchDepartments(params: ListQuery) {
  const { data } = await api.get<ListResponse<DepartmentListItem>>("/departments", { params });
  return data;
}

export async function fetchDepartmentOptions() {
  const { data } = await api.get<DepartmentOption[]>("/departments/options");
  return data;
}

export async function fetchDepartment(id: string) {
  const { data } = await api.get<DepartmentDetail>(`/departments/${id}`);
  return data;
}

export async function createDepartment(values: DepartmentFormValues) {
  const { data } = await api.post<DepartmentListItem>("/departments", values);
  return data;
}

export async function updateDepartment(id: string, values: DepartmentFormValues) {
  const { data } = await api.patch<DepartmentListItem>(`/departments/${id}`, values);
  return data;
}

export async function deleteDepartment(id: string) {
  await api.delete(`/departments/${id}`);
}
