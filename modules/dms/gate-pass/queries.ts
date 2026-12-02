"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { vehicleKeys } from "@/modules/dms/vehicles/queries";
import { lifecycleKey } from "@/modules/dms/vehicles/lifecycle-queries";
import * as gpApi from "./api";
import type {
  AddGpPhotoValues,
  ArriveValues,
  GatePassDetailsValues,
  UpdateGpItemValues,
} from "./schema";

export const gatePassKeys = {
  all: ["gate-pass"] as const,
  vehicle: (vehicleId: string) =>
    [...gatePassKeys.all, "vehicle", vehicleId] as const,
};

export function useVehicleGatePasses(vehicleId?: string) {
  return useQuery({
    queryKey: gatePassKeys.vehicle(vehicleId ?? ""),
    queryFn: () => gpApi.fetchVehicleGatePasses(vehicleId as string),
    enabled: !!vehicleId,
  });
}

// Mutations are scoped to a vehicle so we can refresh its gate-pass list and the
// vehicle lifecycle (dispatch/arrive move the vehicle stage).
function useVehicleInvalidate(vehicleId: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: gatePassKeys.vehicle(vehicleId) });
    qc.invalidateQueries({ queryKey: lifecycleKey(vehicleId) });
    qc.invalidateQueries({ queryKey: vehicleKeys.all });
  };
}

export function useCreateGatePass(vehicleId: string) {
  const invalidate = useVehicleInvalidate(vehicleId);
  return useMutation({
    mutationFn: (values: GatePassDetailsValues) =>
      gpApi.createGatePass(vehicleId, values),
    onSuccess: () => {
      invalidate();
      toast.success("Dispatched — gate pass opened");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateGatePass(vehicleId: string, id: string) {
  const invalidate = useVehicleInvalidate(vehicleId);
  return useMutation({
    mutationFn: (values: GatePassDetailsValues) =>
      gpApi.updateGatePass(id, values),
    onSuccess: () => {
      invalidate();
      toast.success("Transport details updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useArriveGatePass(vehicleId: string, id: string) {
  const invalidate = useVehicleInvalidate(vehicleId);
  return useMutation({
    mutationFn: (values: ArriveValues) => gpApi.arriveGatePass(id, values),
    onSuccess: () => {
      invalidate();
      toast.success("Arrived at dealer");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useCancelGatePass(vehicleId: string, id: string) {
  const invalidate = useVehicleInvalidate(vehicleId);
  return useMutation({
    mutationFn: () => gpApi.cancelGatePass(id),
    onSuccess: () => {
      invalidate();
      toast.success("Gate pass cancelled");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateGatePassItem(vehicleId: string, id: string) {
  const invalidate = useVehicleInvalidate(vehicleId);
  return useMutation({
    mutationFn: ({
      itemId,
      values,
    }: {
      itemId: string;
      values: UpdateGpItemValues;
    }) => gpApi.updateGatePassItem(id, itemId, values),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useAddGatePassPhoto(vehicleId: string, id: string) {
  const invalidate = useVehicleInvalidate(vehicleId);
  return useMutation({
    mutationFn: (values: AddGpPhotoValues) => gpApi.addGatePassPhoto(id, values),
    onSuccess: () => {
      invalidate();
      toast.success("Photo added");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRemoveGatePassPhoto(vehicleId: string, id: string) {
  const invalidate = useVehicleInvalidate(vehicleId);
  return useMutation({
    mutationFn: (photoId: string) => gpApi.removeGatePassPhoto(id, photoId),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });
}
