"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import * as pdiChecklistApi from "./api";
import type { PdiChecklistItemValues, PdiChecklistUpdateValues } from "./schema";

export const pdiChecklistKeys = {
  all: ["pdi-checklist"] as const,
};

export function usePdiChecklist() {
  return useQuery({
    queryKey: pdiChecklistKeys.all,
    queryFn: () => pdiChecklistApi.fetchPdiChecklist(),
  });
}

export function useCreatePdiChecklistItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: PdiChecklistItemValues) => pdiChecklistApi.createPdiChecklistItem(values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: pdiChecklistKeys.all });
      toast.success("Checklist item added");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdatePdiChecklistItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: PdiChecklistUpdateValues }) =>
      pdiChecklistApi.updatePdiChecklistItem(id, values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: pdiChecklistKeys.all });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeletePdiChecklistItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => pdiChecklistApi.deletePdiChecklistItem(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: pdiChecklistKeys.all });
      toast.success("Checklist item removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
