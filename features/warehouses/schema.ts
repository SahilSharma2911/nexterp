import { z } from "zod";
import { phoneField, emailField, pincodeField } from "@/lib/validators";

// Location / stock type (what's stored here).
export const WAREHOUSE_TYPES = [
  "Raw Material",
  "Work In Progress",
  "Finished Goods",
  "Spare Parts",
  "Quarantine",
  "Rejected",
  "In-Transit",
  "Stores",
];

// A "Production store" is a Work-In-Progress warehouse: materials are granted
// into it (via an approved request) and Work Orders build only from it. Match
// either the dropdown label or a short "WIP" seed value.
export function isProductionStore(
  warehouseType: string | null | undefined,
): boolean {
  const t = (warehouseType ?? "").trim().toLowerCase();
  return t === "work in progress" || t === "wip";
}

// Every warehouse falls into exactly one bucket for stock classification:
//  - "dealer"        → out with a dealer / distributor (dealerId set). This is
//                      NOT company stock — it's deducted when allocated out.
//  - "manufacturing" → a production department's own store (WIP). In the hands
//                      of a manufacturing team.
//  - "stock"         → ordinary company stock (main stores, raw material, etc.).
// Company on-hand = manufacturing + stock; dealer stock is tracked separately.
export type WarehouseClass = "dealer" | "manufacturing" | "stock";

export function classifyWarehouse(
  warehouseType: string | null | undefined,
  dealerId: string | null | undefined,
): WarehouseClass {
  if (dealerId) return "dealer";
  if (isProductionStore(warehouseType)) return "manufacturing";
  return "stock";
}

export const WAREHOUSE_CLASS_LABELS: Record<WarehouseClass, string> = {
  dealer: "Dealer",
  manufacturing: "Manufacturing",
  stock: "Stock",
};

// Physical kind in the network hierarchy.
export const WAREHOUSE_KINDS = [
  "Factory",
  "Central",
  "Regional",
  "Dealer",
  "Transit",
];

export const warehouseFormSchema = z.object({
  warehouseName: z.string().trim().min(1, "Warehouse Name is required"),
  warehouseType: z.string().trim().optional(),
  warehouseKind: z.string().trim().optional(),
  dealerId: z.string().trim().optional(),
  addressLine1: z.string().trim().optional(),
  addressLine2: z.string().trim().optional(),
  city: z.string().trim().optional(),
  state: z.string().trim().optional(),
  country: z.string().trim().optional(),
  postalCode: pincodeField,
  phone: phoneField,
  email: emailField,
  contactPerson: z.string().trim().optional(),
  disabled: z.boolean(),
});

export type WarehouseFormValues = z.infer<typeof warehouseFormSchema>;

export const emptyWarehouse: WarehouseFormValues = {
  warehouseName: "",
  warehouseType: "",
  warehouseKind: "",
  dealerId: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  country: "",
  postalCode: "",
  phone: "",
  email: "",
  contactPerson: "",
  disabled: false,
};

export type Warehouse = {
  id: string;
  warehouseName: string;
  warehouseType: string | null;
  warehouseKind: string | null;
  dealerId: string | null;
  dealerName: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  phone: string | null;
  email: string | null;
  contactPerson: string | null;
  disabled: boolean;
  // The production team that owns this store, if any (WIP warehouses).
  departmentName: string | null;
};

export type WarehouseOption = {
  id: string;
  warehouseName: string;
  warehouseKind: string | null;
  warehouseType: string | null;
  dealerId: string | null;
};

export type WarehouseStockRow = {
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  onHand: number;
  reserved: number;
  held: number;
  available: number;
  valuationRate: number;
  stockValue: number;
};

export type WarehousesTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};

export type WarehouseAnalytics = {
  total: number;
  itemsStocked: number; // distinct items with on-hand qty
  stockValue: number; // total valuation across warehouses
  byWarehouse: { name: string; value: number }[];
};
