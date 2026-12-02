"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import * as genealogyApi from "./api";
import type { RecordGenealogyValues } from "./schema";

export const genealogyKeys = {
  workOrder: (id: string) => ["genealogy", "work-order", id] as const,
  vehicle: (id: string) => ["genealogy", "vehicle", id] as const,
};

export function useWorkOrderGenealogy(workOrderId?: string) {
  return useQuery({
    queryKey: genealogyKeys.workOrder(workOrderId ?? ""),
    queryFn: () => genealogyApi.fetchWorkOrderGenealogy(workOrderId as string),
    enabled: !!workOrderId,
  });
}

export function useVehicleGenealogy(vehicleId?: string) {
  return useQuery({
    queryKey: genealogyKeys.vehicle(vehicleId ?? ""),
    queryFn: () => genealogyApi.fetchVehicleGenealogy(vehicleId as string),
    enabled: !!vehicleId,
  });
}

export function useRecordGenealogy(workOrderId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: RecordGenealogyValues) =>
      genealogyApi.recordGenealogy(workOrderId, values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: genealogyKeys.workOrder(workOrderId) });
      qc.invalidateQueries({ queryKey: ["serials"] });
      toast.success("Genealogy recorded");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
