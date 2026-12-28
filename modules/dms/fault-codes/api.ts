import { api } from "@/lib/axios";
import type { ListQuery, ListResponse } from "@/lib/api-list";
import type { FaultCode, FaultCodeFormValues } from "./schema";

export type FaultCodesQuery = ListQuery;

export async function fetchFaultCodes(params: FaultCodesQuery) {
  const { data } = await api.get<ListResponse<FaultCode>>("/fault-codes", {
    params,
  });
  return data;
}

export async function fetchFaultCode(id: string) {
  const { data } = await api.get<FaultCode>(`/fault-codes/${id}`);
  return data;
}

export type FaultCodeOption = {
  code: string;
  description: string;
  component: string | null;
  severity: string;
  oemResponsible: boolean;
  eligibilityNote: string | null;
};

export async function fetchFaultCodeOptions() {
  const { data } = await api.get<FaultCodeOption[]>("/fault-codes/options");
  return data;
}

export async function createFaultCode(values: FaultCodeFormValues) {
  const { data } = await api.post<FaultCode>("/fault-codes", values);
  return data;
}

export async function updateFaultCode(id: string, values: FaultCodeFormValues) {
  const { data } = await api.patch<FaultCode>(`/fault-codes/${id}`, values);
  return data;
}

export async function deleteFaultCode(id: string) {
  await api.delete(`/fault-codes/${id}`);
}
