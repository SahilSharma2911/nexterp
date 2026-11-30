import { api } from "@/lib/axios";
import type { ListQuery, ListResponse } from "@/lib/api-list";
import type {
  Customer,
  CustomerDetail,
  CustomerFormValues,
  CustomerOption,
} from "./schema";

export type CustomersQuery = ListQuery & {
  approvalStatus?: string;
  classification?: string;
};

export async function fetchCustomerOptions() {
  const { data } = await api.get<CustomerOption[]>("/customers/options");
  return data;
}

export async function fetchCustomers(params: CustomersQuery) {
  const { data } = await api.get<ListResponse<Customer>>("/customers", {
    params,
  });
  return data;
}

export async function fetchCustomer(id: string) {
  const { data } = await api.get<CustomerDetail>(`/customers/${id}`);
  return data;
}

export async function createCustomer(values: CustomerFormValues) {
  const { data } = await api.post<CustomerDetail>("/customers", values);
  return data;
}

export async function updateCustomer(id: string, values: CustomerFormValues) {
  const { data } = await api.patch<CustomerDetail>(`/customers/${id}`, values);
  return data;
}

export async function deleteCustomer(id: string) {
  await api.delete(`/customers/${id}`);
}

export async function approveCustomer(id: string) {
  await api.post(`/customers/${id}/approve`);
}

export async function rejectCustomer(id: string, reason?: string) {
  await api.post(`/customers/${id}/reject`, { reason });
}

export async function suspendCustomer(id: string) {
  await api.post(`/customers/${id}/suspend`);
}

export async function reactivateCustomer(id: string) {
  await api.post(`/customers/${id}/reactivate`);
}

export async function addCustomerDocument(
  id: string,
  doc: { docType: string; fileName: string; fileUrl: string },
) {
  await api.post(`/customers/${id}/documents`, doc);
}

export async function removeCustomerDocument(id: string, docId: string) {
  await api.delete(`/customers/${id}/documents/${docId}`);
}
