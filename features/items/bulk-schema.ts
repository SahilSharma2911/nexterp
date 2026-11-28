import { z } from "zod";

// One CSV row = one item. Items are matched by item_code: existing codes are
// updated, new codes created (duplicate detection / upsert).
export const itemImportRowSchema = z.object({
  itemCode: z.string().trim().min(1, "item_code is required"),
  itemName: z.string().trim().min(1, "item_name is required"),
  classification: z.string().trim().optional(),
  brand: z.string().trim().optional(),
  uom: z.string().trim().optional(),
  hsnCode: z.string().trim().optional(),
  valuationRate: z.number().min(0).optional(),
  salesRate: z.number().min(0).optional(),
  reorderLevel: z.number().min(0).optional(),
  isStockItem: z.boolean().optional(),
  hasBatchNo: z.boolean().optional(),
  hasSerialNo: z.boolean().optional(),
});

export type ItemImportRow = z.infer<typeof itemImportRowSchema>;

export const itemImportRequestSchema = z.object({
  rows: z.array(itemImportRowSchema).min(1, "Add at least one row"),
});

export type ItemImportResult = {
  created: number;
  updated: number;
  errors: string[];
};

export const ITEM_IMPORT_COLUMNS = [
  "item_code",
  "item_name",
  "classification",
  "brand",
  "uom",
  "hsn_code",
  "valuation_rate",
  "sales_rate",
  "reorder_level",
  "is_stock_item",
  "has_batch",
  "has_serial",
] as const;

export const ITEM_IMPORT_TEMPLATE = `item_code,item_name,classification,brand,uom,hsn_code,valuation_rate,sales_rate,reorder_level,is_stock_item,has_batch,has_serial
BATTERY-48V,48V Lithium Battery Pack,Spare Part,Seeka,Nos,850760,25000,32000,5,yes,yes,yes
TYRE-90,90/90 Tubeless Tyre,Spare Part,MRF,Nos,4011,1100,1600,10,yes,no,no
HELMET-FF,Full-Face Helmet,Accessory,Steelbird,Nos,650610,900,1500,8,yes,no,no
`;
