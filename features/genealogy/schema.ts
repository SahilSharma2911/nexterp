import { z } from "zod";

export const recordGenealogySchema = z.object({
  finishedSerial: z.string().trim().min(1, "Enter the finished unit's VIN/serial"),
  components: z
    .array(
      z.object({
        itemId: z.string().min(1, "Pick a component"),
        serial: z.string().trim().min(1, "Enter the component serial"),
      }),
    )
    .min(1, "Add at least one installed component"),
});
export type RecordGenealogyValues = z.infer<typeof recordGenealogySchema>;

export type GenealogyRow = {
  id: string;
  workOrderId: string | null;
  finishedItemId: string;
  finishedSerial: string;
  componentItemId: string;
  componentItemCode: string;
  componentItemName: string;
  componentSerial: string;
  componentStatus: string;
  installedAt: string;
  byUser: string | null;
};

export type FinishedUnit = {
  finishedSerial: string;
  components: GenealogyRow[];
};
