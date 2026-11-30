"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import * as customersApi from "./api";
import type { CustomersQuery } from "./api";
import type { CustomerFormValues } from "./schema";

export const customerKeys = {
  all: ["customers"] as const,
  lists: () => [...customerKeys.all, "list"] as const,
  list: (params: CustomersQuery) => [...customerKeys.lists(), params] as const,
  detail: (id: string) => [...customerKeys.all, "detail", id] as const,
};

export function useCustomers(params: CustomersQuery) {
  return useQuery({
    queryKey: customerKeys.list(params),
    queryFn: () => customersApi.fetchCustomers(params),
    placeholderData: keepPreviousData,
  });
}

export function useCustomerOptions() {
  return useQuery({
    queryKey: [...customerKeys.all, "options"] as const,
    queryFn: () => customersApi.fetchCustomerOptions(),
    staleTime: 5 * 60_000,
  });
}

export function useCustomer(id?: string) {
  return useQuery({
    queryKey: customerKeys.detail(id ?? ""),
    queryFn: () => customersApi.fetchCustomer(id as string),
    enabled: !!id,
  });
}

export function useCreateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: CustomerFormValues) =>
      customersApi.createCustomer(values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: customerKeys.all });
      toast.success("Customer created");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: CustomerFormValues }) =>
      customersApi.updateCustomer(id, values),
    onSuccess: (row) => {
      qc.invalidateQueries({ queryKey: customerKeys.all });
      qc.setQueryData(customerKeys.detail(row.id), row);
      toast.success("Customer updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => customersApi.deleteCustomer(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: customerKeys.all });
      toast.success("Customer deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

function useCustomerAction(
  fn: (id: string) => Promise<void>,
  okMessage: string,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (_d, id) => {
      qc.invalidateQueries({ queryKey: customerKeys.all });
      qc.invalidateQueries({ queryKey: customerKeys.detail(id) });
      toast.success(okMessage);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export const useApproveCustomer = () =>
  useCustomerAction(customersApi.approveCustomer, "Customer approved");
export const useSuspendCustomer = () =>
  useCustomerAction(customersApi.suspendCustomer, "Customer suspended");
export const useReactivateCustomer = () =>
  useCustomerAction(customersApi.reactivateCustomer, "Customer reactivated");

export function useRejectCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      customersApi.rejectCustomer(id, reason),
    onSuccess: (_d, { id }) => {
      qc.invalidateQueries({ queryKey: customerKeys.all });
      qc.invalidateQueries({ queryKey: customerKeys.detail(id) });
      toast.success("Customer rejected");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useAddCustomerDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      doc,
    }: {
      id: string;
      doc: { docType: string; fileName: string; fileUrl: string };
    }) => customersApi.addCustomerDocument(id, doc),
    onSuccess: (_d, { id }) => {
      qc.invalidateQueries({ queryKey: customerKeys.detail(id) });
      toast.success("Document added");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRemoveCustomerDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, docId }: { id: string; docId: string }) =>
      customersApi.removeCustomerDocument(id, docId),
    onSuccess: (_d, { id }) => {
      qc.invalidateQueries({ queryKey: customerKeys.detail(id) });
      toast.success("Document removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
