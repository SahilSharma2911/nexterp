import { api } from "@/lib/axios";
import type { ListQuery, ListResponse } from "@/lib/api-list";
import type { Reservation, ReservationFormValues } from "./schema";

export async function fetchReservations(
  params: ListQuery & { status?: string; itemId?: string; warehouseId?: string },
) {
  const { data } = await api.get<ListResponse<Reservation>>("/reservations", {
    params,
  });
  return data;
}

export async function createReservation(values: ReservationFormValues) {
  const { data } = await api.post<Reservation>("/reservations", values);
  return data;
}

export async function fetchAvailability(itemId: string, warehouseId: string) {
  const { data } = await api.get<{
    onHand: number;
    reserved: number;
    available: number;
  }>("/reservations/available", { params: { itemId, warehouseId } });
  return data;
}

export async function releaseReservation(id: string) {
  const { data } = await api.post<Reservation>(`/reservations/${id}/release`);
  return data;
}

export async function fulfillReservation(id: string) {
  const { data } = await api.post<Reservation>(`/reservations/${id}/fulfill`);
  return data;
}
