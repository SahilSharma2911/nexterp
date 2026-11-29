import { api } from "@/lib/axios";
import type { BomRequirement } from "@/lib/services/material-planning";

export type { BomRequirement };

export async function fetchBomRequirement(params: {
  bomId: string;
  qty: number;
  warehouseId?: string;
}) {
  const { data } = await api.get<BomRequirement>("/material-planning", {
    params,
  });
  return data;
}
