import { z } from "zod";

export const bomComponentSchema = z.object({
  itemId: z.string().min(1, "Select an item"),
  qty: z.number().positive("Qty must be > 0"),
  rate: z.number().min(0, "Rate must be ≥ 0"),
  // Preferred warehouse to issue this component from (optional).
  warehouseId: z.string().optional(),
  remarks: z.string().trim().optional(),
  // Approved substitute item ids for this component.
  alternativeItemIds: z.array(z.string()).optional(),
});

export const bomFormSchema = z
  .object({
    itemId: z.string().min(1, "Select the finished item"),
    quantity: z.number().positive("Quantity must be > 0"),
    // Validity window (optional) — when this BOM version is effective.
    effectiveFrom: z.string().optional(),
    effectiveUntil: z.string().optional(),
    remarks: z.string().trim().optional(),
    items: z.array(bomComponentSchema).min(1, "Add at least one component"),
  })
  .superRefine((v, ctx) => {
    v.items.forEach((it, i) => {
      if (it.itemId && it.itemId === v.itemId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "A component can't be the finished item",
          path: ["items", i, "itemId"],
        });
      }
    });
  });

export type BomFormValues = z.infer<typeof bomFormSchema>;

export const emptyBomComponent = {
  itemId: "",
  qty: 1,
  rate: 0,
  warehouseId: "",
  remarks: "",
  alternativeItemIds: [] as string[],
};

export const emptyBom: BomFormValues = {
  itemId: "",
  quantity: 1,
  effectiveFrom: "",
  effectiveUntil: "",
  remarks: "",
  items: [{ ...emptyBomComponent }],
};

// ---- read models ----

export const BOM_APPROVAL_STATUSES = [
  "DRAFT",
  "PENDING",
  "APPROVED",
  "REJECTED",
] as const;
export type BomApprovalStatus = (typeof BOM_APPROVAL_STATUSES)[number];
export const BOM_APPROVAL_LABELS: Record<BomApprovalStatus, string> = {
  DRAFT: "Draft",
  PENDING: "Under Review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

export type BomListItem = {
  id: string;
  name: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  version: number;
  status: string;
  approvalStatus: BomApprovalStatus;
  isDefault: boolean;
  isActive: boolean;
  componentCount: number;
  totalCost: number;
};

export type BomComponentAlt = {
  itemId: string;
  itemCode: string;
  itemName: string;
};

export type BomComponent = {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  category: string | null; // item operational role (e.g. Component, Spare part)
  qty: number;
  uom: string;
  rate: number;
  amount: number;
  warehouseId: string | null;
  warehouseName: string | null;
  remarks: string | null;
  alternatives: BomComponentAlt[];
  // If this component is itself a manufactured item with an approved BOM.
  subBomId: string | null;
};

export type BomExplosion = {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  qty: number;
  rate: number;
  amount: number;
};

export type BomDetail = {
  id: string;
  name: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  // Who may approve this BoM, in access-level words (dynamic, from the matrix).
  approverLabel: string;
  uom: string;
  version: number;
  status: string;
  approvalStatus: BomApprovalStatus;
  approvedBy: string | null;
  approvedAt: string | null;
  rejectedReason: string | null;
  isDefault: boolean;
  isActive: boolean;
  totalCost: number;
  effectiveFrom: string | null;
  effectiveUntil: string | null;
  remarks: string | null;
  items: BomComponent[];
  explosionItems: BomExplosion[];
  // Production history — work orders built from this BOM.
  workOrders: {
    id: string;
    name: string;
    qty: number;
    producedQty: number;
    rejectedQty: number;
    status: string;
    createdAt: string;
  }[];
  // Production plans that scheduled this BOM.
  productionPlans: {
    id: string;
    name: string;
    status: string;
    qty: number;
    createdAt: string;
  }[];
  // Material-planning runs for this BOM.
  materialPlanRuns: {
    id: string;
    targetQty: number;
    buildable: number;
    shortage: boolean;
    runBy: string | null;
    createdAt: string;
  }[];
};

export type BomOption = {
  id: string;
  name: string;
  itemCode: string;
  itemName: string;
  quantity: number;
};

export type BomsTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
