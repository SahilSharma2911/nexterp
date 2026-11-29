"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import type { ListQuery } from "@/lib/api-list";
import * as reservationsApi from "./api";
import type { ReservationFormValues } from "./schema";

type ReservationsQuery = ListQuery & {
  status?: string;
  itemId?: string;
  warehouseId?: string;
};

export const reservationKeys = {
  all: ["reservations"] as const,
  list: (params: ReservationsQuery) =>
    [...reservationKeys.all, "list", params] as const,
};

export function useReservationAvailability(itemId: string, warehouseId: string) {
  return useQuery({
    queryKey: [...reservationKeys.all, "available", itemId, warehouseId] as const,
    queryFn: () => reservationsApi.fetchAvailability(itemId, warehouseId),
    enabled: !!itemId && !!warehouseId,
    staleTime: 10_000,
  });
}

export function useReservations(params: ReservationsQuery) {
  return useQuery({
    queryKey: reservationKeys.list(params),
    queryFn: () => reservationsApi.fetchReservations(params),
    placeholderData: keepPreviousData,
  });
}

export function useCreateReservation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: ReservationFormValues) =>
      reservationsApi.createReservation(values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: reservationKeys.all });
      toast.success("Stock reserved");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useReleaseReservation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => reservationsApi.releaseReservation(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: reservationKeys.all });
      toast.success("Reservation released");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useFulfillReservation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => reservationsApi.fulfillReservation(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: reservationKeys.all });
      toast.success("Reservation fulfilled");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
