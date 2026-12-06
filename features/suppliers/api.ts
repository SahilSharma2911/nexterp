import { api } from "@/lib/axios";
import type { ListQuery, ListResponse } from "@/lib/api-list";
import type {
  Supplier,
  SupplierDetail,
  SupplierFormValues,
  SupplierItemFormValues,
  SupplierItemRow,
  SupplierOption,
  SupplierPerformance,
} from "./schema";

export type SuppliersQuery = ListQuery & {
  approvalStatus?: string;
  category?: string;
};

export async function fetchSupplierOptions() {
  const { data } = await api.get<SupplierOption[]>("/suppliers/options");
  return data;
}

export async function fetchSuppliers(params: SuppliersQuery) {
  const { data } = await api.get<ListResponse<Supplier>>("/suppliers", {
    params,
  });
  return data;
}

export async function fetchSupplier(id: string) {
  const { data } = await api.get<SupplierDetail>(`/suppliers/${id}`);
  return data;
}

export type SupplierPoRow = {
  id: string;
  name: string;
  postingAt: string;
  status: string;
  approvalStatus: string;
  grandTotal: number;
  requiredBy: string | null;
};
export type SupplierReceiptRow = {
  id: string;
  name: string;
  postingAt: string;
  status: string;
  totalAmount: number;
  rejectedQty: number;
};
export type SupplierPaymentRow = {
  id: string;
  name: string;
  postingAt: string;
  status: string;
  amount: number;
  account: string;
  remarks: string | null;
};

export async function fetchSupplierByBarcode(code: string) {
  const { data } = await api.get<{
    id: string;
    code: string | null;
    supplierName: string;
  } | null>("/suppliers/by-barcode", { params: { code } });
  return data;
}

export async function fetchSupplierTransactions(id: string) {
  const { data } = await api.get<{
    purchaseOrders: SupplierPoRow[];
    purchaseReceipts: SupplierReceiptRow[];
  }>(`/suppliers/${id}/transactions`);
  return data;
}

export async function fetchSupplierPayments(id: string) {
  const { data } = await api.get<{ payments: SupplierPaymentRow[] }>(
    `/suppliers/${id}/payments`,
  );
  return data.payments;
}

export async function createSupplier(values: SupplierFormValues) {
  const { data } = await api.post<SupplierDetail>("/suppliers", values);
  return data;
}

export async function updateSupplier(id: string, values: SupplierFormValues) {
  const { data } = await api.patch<SupplierDetail>(`/suppliers/${id}`, values);
  return data;
}

export async function deleteSupplier(id: string) {
  await api.delete(`/suppliers/${id}`);
}

export async function approveSupplier(id: string) {
  await api.post(`/suppliers/${id}/approve`);
}

export async function rejectSupplier(id: string, reason?: string) {
  await api.post(`/suppliers/${id}/reject`, { reason });
}

export async function suspendSupplier(id: string) {
  await api.post(`/suppliers/${id}/suspend`);
}

export async function reactivateSupplier(id: string) {
  await api.post(`/suppliers/${id}/reactivate`);
}

export async function setSupplierBankVerified(id: string, verified: boolean) {
  await api.post(`/suppliers/${id}/bank`, { verified });
}

export async function addSupplierDocument(
  id: string,
  doc: { docType: string; fileName: string; fileUrl: string },
) {
  await api.post(`/suppliers/${id}/documents`, doc);
}

export async function removeSupplierDocument(id: string, docId: string) {
  await api.delete(`/suppliers/${id}/documents/${docId}`);
}

export async function fetchSupplierItems(id: string) {
  const { data } = await api.get<SupplierItemRow[]>(`/suppliers/${id}/items`);
  return data;
}

export async function addSupplierItem(id: string, values: SupplierItemFormValues) {
  await api.post(`/suppliers/${id}/items`, values);
}

export async function updateSupplierItem(
  id: string,
  mapId: string,
  values: SupplierItemFormValues,
) {
  await api.patch(`/suppliers/${id}/items/${mapId}`, values);
}

export async function removeSupplierItem(id: string, mapId: string) {
  await api.delete(`/suppliers/${id}/items/${mapId}`);
}

export async function fetchSupplierPerformance(id: string) {
  const { data } = await api.get<SupplierPerformance>(
    `/suppliers/${id}/performance`,
  );
  return data;
}
