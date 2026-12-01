"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/axios";
import type { LocationRack, WarehouseHold } from "@/lib/services/locations";

export const locationKeys = {
  warehouse: (id: string) => ["locations", "warehouse", id] as const,
  holds: (id: string) => ["locations", "holds", id] as const,
};

export function useWarehouseLocations(warehouseId?: string) {
  return useQuery({
    queryKey: locationKeys.warehouse(warehouseId ?? ""),
    queryFn: async () => {
      const { data } = await api.get<LocationRack[]>(
        `/warehouses/${warehouseId}/locations`,
      );
      return data;
    },
    enabled: !!warehouseId,
  });
}

export function useWarehouseReservations(warehouseId?: string) {
  return useQuery({
    queryKey: locationKeys.holds(warehouseId ?? ""),
    queryFn: async () => {
      const { data } = await api.get<WarehouseHold[]>(
        `/warehouses/${warehouseId}/reservations`,
      );
      return data;
    },
    enabled: !!warehouseId,
  });
}
