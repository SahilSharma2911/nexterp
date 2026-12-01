"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/axios";
import type { LocationRack } from "@/lib/services/locations";

export const locationKeys = {
  warehouse: (id: string) => ["locations", "warehouse", id] as const,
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
