"use client";

import { useQuery } from "@tanstack/react-query";
import * as api from "./api";

export function useBomRequirement(
  bomId: string,
  qty: number,
  warehouseId: string,
) {
  return useQuery({
    queryKey: ["material-planning", bomId, qty, warehouseId] as const,
    queryFn: () =>
      api.fetchBomRequirement({
        bomId,
        qty,
        warehouseId: warehouseId || undefined,
      }),
    enabled: !!bomId && qty > 0,
    staleTime: 10_000,
  });
}
