"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { vehicleKeys } from "@/modules/dms/vehicles/queries";
import { lifecycleKey } from "@/modules/dms/vehicles/lifecycle-queries";
import * as hoApi from "./api";
import type {
  AddHandoverPhotoValues,
  HandoverDetailsValues,
  SignHandoverValues,
  UpdateHandoverItemValues,
} from "./schema";

export const handoverKeys = {
  all: ["handover"] as const,
  vehicle: (vehicleId: string) =>
    [...handoverKeys.all, "vehicle", vehicleId] as const,
};

export function useVehicleHandover(vehicleId?: string) {
  return useQuery({
    queryKey: handoverKeys.vehicle(vehicleId ?? ""),
    queryFn: () => hoApi.fetchVehicleHandover(vehicleId as string),
    enabled: !!vehicleId,
  });
}

function useVehicleInvalidate(vehicleId: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: handoverKeys.vehicle(vehicleId) });
    qc.invalidateQueries({ queryKey: lifecycleKey(vehicleId) });
    qc.invalidateQueries({ queryKey: vehicleKeys.all });
  };
}

export function useCreateHandover(vehicleId: string) {
  const invalidate = useVehicleInvalidate(vehicleId);
  return useMutation({
    mutationFn: (values: { customerId?: string | null; customerName?: string | null; customerPhone?: string | null }) =>
      hoApi.createHandover(vehicleId, values),
    onSuccess: () => {
      invalidate();
      toast.success("Handover started");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateHandover(vehicleId: string, id: string) {
  const invalidate = useVehicleInvalidate(vehicleId);
  return useMutation({
    mutationFn: (values: HandoverDetailsValues) =>
      hoApi.updateHandover(id, values),
    onSuccess: () => {
      invalidate();
      toast.success("Handover updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateHandoverItem(vehicleId: string, id: string) {
  const invalidate = useVehicleInvalidate(vehicleId);
  return useMutation({
    mutationFn: ({
      itemId,
      values,
    }: {
      itemId: string;
      values: UpdateHandoverItemValues;
    }) => hoApi.updateHandoverItem(id, itemId, values),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSignHandover(vehicleId: string, id: string) {
  const invalidate = useVehicleInvalidate(vehicleId);
  return useMutation({
    mutationFn: (values: SignHandoverValues) => hoApi.signHandover(id, values),
    onSuccess: () => {
      invalidate();
      toast.success("Customer sign-off captured");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRevokeHandoverSignoff(vehicleId: string, id: string) {
  const invalidate = useVehicleInvalidate(vehicleId);
  return useMutation({
    mutationFn: () => hoApi.revokeHandoverSignoff(id),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useAddHandoverPhoto(vehicleId: string, id: string) {
  const invalidate = useVehicleInvalidate(vehicleId);
  return useMutation({
    mutationFn: (values: AddHandoverPhotoValues) =>
      hoApi.addHandoverPhoto(id, values),
    onSuccess: () => {
      invalidate();
      toast.success("Photo added");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRemoveHandoverPhoto(vehicleId: string, id: string) {
  const invalidate = useVehicleInvalidate(vehicleId);
  return useMutation({
    mutationFn: (photoId: string) => hoApi.removeHandoverPhoto(id, photoId),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useCompleteHandover(vehicleId: string, id: string) {
  const invalidate = useVehicleInvalidate(vehicleId);
  return useMutation({
    mutationFn: () => hoApi.completeHandover(id),
    onSuccess: () => {
      invalidate();
      toast.success("Handover completed — vehicle delivered");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useCancelHandover(vehicleId: string, id: string) {
  const invalidate = useVehicleInvalidate(vehicleId);
  return useMutation({
    mutationFn: () => hoApi.cancelHandover(id),
    onSuccess: () => {
      invalidate();
      toast.success("Handover cancelled");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
