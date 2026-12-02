import { api } from "@/lib/axios";
import type {
  FinishedUnit,
  GenealogyRow,
  RecordGenealogyValues,
} from "./schema";

export async function fetchWorkOrderGenealogy(workOrderId: string) {
  const { data } = await api.get<FinishedUnit[]>(
    `/work-orders/${workOrderId}/genealogy`,
  );
  return data;
}

export async function recordGenealogy(
  workOrderId: string,
  values: RecordGenealogyValues,
) {
  await api.post(`/work-orders/${workOrderId}/genealogy`, values);
}

export async function fetchVehicleGenealogy(vehicleId: string) {
  const { data } = await api.get<GenealogyRow[]>(
    `/vehicles/${vehicleId}/genealogy`,
  );
  return data;
}
