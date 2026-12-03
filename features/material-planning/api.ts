import { api } from "@/lib/axios";
import type {
  BomRequirement,
  PlanRunSummary,
} from "@/lib/services/material-planning";

export type { BomRequirement, PlanRunSummary };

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

export async function saveMaterialPlanRun(body: {
  bomId: string;
  targetQty: number;
  warehouseId?: string;
  note?: string;
}) {
  const { data } = await api.post<{ id: string }>("/material-planning", body);
  return data;
}

export async function fetchMaterialPlanRuns() {
  const { data } = await api.get<{ runs: PlanRunSummary[] }>(
    "/material-planning/runs",
  );
  return data.runs;
}
