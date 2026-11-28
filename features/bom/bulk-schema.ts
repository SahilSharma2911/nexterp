import { z } from "zod";

// One CSV row = one component line. Rows are grouped by finishedCode into BOMs.
// finishedQty is taken from the first row of each finished item.
export const bulkBomRowSchema = z.object({
  finishedCode: z.string().trim().min(1, "Finished item code is required"),
  finishedQty: z.number().positive("Finished qty must be > 0"),
  componentCode: z.string().trim().min(1, "Component code is required"),
  qty: z.number().positive("Component qty must be > 0"),
  // Optional — falls back to the component item's valuation rate.
  rate: z.number().min(0).optional(),
});

export type BulkBomRow = z.infer<typeof bulkBomRowSchema>;

export const bulkBomRequestSchema = z.object({
  rows: z.array(bulkBomRowSchema).min(1, "Add at least one row"),
});

export type BulkBomResult = {
  created: number;
  names: string[];
  errors: string[];
};

// The CSV header + column order used by the template and the parser.
export const BULK_BOM_COLUMNS = [
  "finished_code",
  "finished_qty",
  "component_code",
  "qty",
  "rate",
] as const;

export const BULK_BOM_TEMPLATE = `finished_code,finished_qty,component_code,qty,rate
SEEKA-S1,1,BATTERY-48V,1,25000
SEEKA-S1,1,MOTOR-1KW,1,8000
SEEKA-S1,1,TYRE-90,2,1200
SEEKA-X2,1,BATTERY-60V,1,
`;
