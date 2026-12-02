"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import * as pdiApi from "./api";
import type {
  CreatePdiValues,
  DefectValues,
  PdiDetailsValues,
  SetSignoffValues,
  UpdateDefectValues,
  UpdateItemValues,
} from "./schema";

export const pdiKeys = {
  all: ["pdi"] as const,
  lists: () => [...pdiKeys.all, "list"] as const,
  list: (params: pdiApi.PdiQuery) => [...pdiKeys.lists(), params] as const,
  detail: (id: string) => [...pdiKeys.all, "detail", id] as const,
};

export function usePdis(params: pdiApi.PdiQuery) {
  return useQuery({
    queryKey: pdiKeys.list(params),
    queryFn: () => pdiApi.fetchPdis(params),
    placeholderData: keepPreviousData,
  });
}

export function usePdi(id?: string) {
  return useQuery({
    queryKey: pdiKeys.detail(id ?? ""),
    queryFn: () => pdiApi.fetchPdi(id as string),
    enabled: !!id,
  });
}

export function usePdiAnalytics() {
  return useQuery({
    queryKey: [...pdiKeys.all, "analytics"] as const,
    queryFn: () => pdiApi.fetchPdiAnalytics(),
    staleTime: 60_000,
  });
}

export function useCreatePdi() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: CreatePdiValues) => pdiApi.createPdi(values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: pdiKeys.all });
      toast.success("PDI opened");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdatePdiDetails(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: PdiDetailsValues) =>
      pdiApi.updatePdiDetails(id, values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: pdiKeys.detail(id) });
      toast.success("Inspection details updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeletePdi() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => pdiApi.deletePdi(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: pdiKeys.all });
      toast.success("PDI deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useCancelPdi(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => pdiApi.cancelPdi(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: pdiKeys.all });
      qc.invalidateQueries({ queryKey: pdiKeys.detail(id) });
      toast.success("PDI cancelled");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

// --- detail-scoped mutations (invalidate just this PDI + analytics) ---

export function useUpdatePdiItem(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      itemId,
      values,
    }: {
      itemId: string;
      values: UpdateItemValues;
    }) => pdiApi.updatePdiItem(id, itemId, values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: pdiKeys.detail(id) });
      qc.invalidateQueries({ queryKey: [...pdiKeys.all, "analytics"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSetPdiSignoff(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: SetSignoffValues) =>
      pdiApi.setPdiSignoff(id, values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: pdiKeys.detail(id) });
      qc.invalidateQueries({ queryKey: pdiKeys.all });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useAddPdiPhoto(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: { url: string; caption?: string }) =>
      pdiApi.addPdiPhoto(id, values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: pdiKeys.detail(id) });
      toast.success("Photo added");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRemovePdiPhoto(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (photoId: string) => pdiApi.removePdiPhoto(id, photoId),
    onSuccess: () => qc.invalidateQueries({ queryKey: pdiKeys.detail(id) }),
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useAddPdiDefect(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: DefectValues) => pdiApi.addPdiDefect(id, values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: pdiKeys.detail(id) });
      qc.invalidateQueries({ queryKey: pdiKeys.all });
      toast.success("Defect logged");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdatePdiDefect(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      defectId,
      values,
    }: {
      defectId: string;
      values: UpdateDefectValues;
    }) => pdiApi.updatePdiDefect(id, defectId, values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: pdiKeys.detail(id) });
      qc.invalidateQueries({ queryKey: pdiKeys.all });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRemovePdiDefect(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (defectId: string) => pdiApi.removePdiDefect(id, defectId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: pdiKeys.detail(id) });
      qc.invalidateQueries({ queryKey: pdiKeys.all });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
