"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import * as fcApi from "./api";
import type { FaultCodeFormValues } from "./schema";

export const faultCodeKeys = {
  all: ["fault-codes"] as const,
  lists: () => [...faultCodeKeys.all, "list"] as const,
  list: (p: fcApi.FaultCodesQuery) => [...faultCodeKeys.lists(), p] as const,
  detail: (id: string) => [...faultCodeKeys.all, "detail", id] as const,
};

export function useFaultCodes(params: fcApi.FaultCodesQuery) {
  return useQuery({
    queryKey: faultCodeKeys.list(params),
    queryFn: () => fcApi.fetchFaultCodes(params),
    placeholderData: keepPreviousData,
  });
}

export function useFaultCode(id?: string) {
  return useQuery({
    queryKey: faultCodeKeys.detail(id ?? ""),
    queryFn: () => fcApi.fetchFaultCode(id as string),
    enabled: !!id,
  });
}

export function useFaultCodeOptions() {
  return useQuery({
    queryKey: [...faultCodeKeys.all, "options"] as const,
    queryFn: () => fcApi.fetchFaultCodeOptions(),
    staleTime: 5 * 60_000,
  });
}

export function useCreateFaultCode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: FaultCodeFormValues) => fcApi.createFaultCode(values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: faultCodeKeys.lists() });
      toast.success("Fault code created");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateFaultCode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: FaultCodeFormValues }) =>
      fcApi.updateFaultCode(id, values),
    onSuccess: (_d, { id }) => {
      qc.invalidateQueries({ queryKey: faultCodeKeys.lists() });
      qc.invalidateQueries({ queryKey: faultCodeKeys.detail(id) });
      toast.success("Fault code updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteFaultCode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => fcApi.deleteFaultCode(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: faultCodeKeys.lists() });
      toast.success("Fault code deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
