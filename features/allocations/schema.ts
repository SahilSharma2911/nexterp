import { z } from "zod";

export const allocationLineSchema = z.object({
  // Each line is drawn from its own warehouse, so one allocation can pull
  // different materials from different warehouses.
  sourceWarehouseId: z.string().min(1, "Pick a source warehouse"),
  itemId: z.string().min(1, "Select an item"),
  qty: z.number().positive("Qty must be > 0"),
});

export const allocationFormSchema = z.object({
  departmentId: z.string().min(1, "Pick a team"),
  remarks: z.string().trim().optional().nullable(),
  lines: z.array(allocationLineSchema).min(1, "Add at least one item"),
});

export type AllocationFormValues = z.infer<typeof allocationFormSchema>;

export const emptyAllocationLine = { sourceWarehouseId: "", itemId: "", qty: 1 };

export const emptyAllocation: AllocationFormValues = {
  departmentId: "",
  remarks: "",
  lines: [{ ...emptyAllocationLine }],
};

export type AllocationTarget = {
  departmentId: string;
  departmentName: string;
  accessRole: string;
  warehouseId: string;
  warehouseName: string;
};

// A production team's procurement request → becomes a Purchase Requisition.
export const materialRequestFormSchema = z.object({
  departmentId: z.string().optional().nullable(),
  requiredBy: z.string().optional().nullable(),
  remarks: z.string().trim().optional().nullable(),
  lines: z
    .array(
      z.object({
        itemId: z.string().min(1, "Select an item"),
        qty: z.number().positive("Qty must be > 0"),
      }),
    )
    .min(1, "Add at least one item"),
});
export type MaterialRequestFormValues = z.infer<typeof materialRequestFormSchema>;
export const emptyMaterialRequest: MaterialRequestFormValues = {
  departmentId: "",
  requiredBy: "",
  remarks: "",
  lines: [{ itemId: "", qty: 1 }],
};

export type ProcurementRequestRow = {
  id: string;
  name: string;
  status: string;
  teamName: string | null;
  itemCount: number;
  totalQty: number;
  createdBy: string | null;
  createdAt: string;
};

export const RETURN_REASONS = [
  "Excess / unused",
  "Damaged / defective",
  "Wrong item",
  "Replacement needed",
] as const;

// Damaged / for-replacement is written off (leaves inventory); the rest go back
// to a warehouse (so a destination is required).
export const RETURN_WRITE_OFF_REASONS: readonly string[] = [
  "Damaged / defective",
  "Replacement needed",
];
export const isReturnWriteOff = (reason: string) =>
  RETURN_WRITE_OFF_REASONS.includes(reason);

export const returnFormSchema = z
  .object({
    departmentId: z.string().min(1, "Pick a team"),
    destinationWarehouseId: z.string().optional().nullable(),
    reason: z.string().min(1, "Pick a reason"),
    remarks: z.string().trim().optional().nullable(),
    lines: z
      .array(
        z.object({
          itemId: z.string().min(1, "Select an item"),
          qty: z.number().positive("Qty must be > 0"),
        }),
      )
      .min(1, "Add at least one item"),
  })
  .superRefine((v, ctx) => {
    if (!isReturnWriteOff(v.reason) && !v.destinationWarehouseId)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Pick where to return it",
        path: ["destinationWarehouseId"],
      });
  });
export type ReturnFormValues = z.infer<typeof returnFormSchema>;
export const emptyReturn: ReturnFormValues = {
  departmentId: "",
  destinationWarehouseId: "",
  reason: "Excess / unused",
  remarks: "",
  lines: [{ itemId: "", qty: 1 }],
};

export type ReturnRow = {
  id: string;
  name: string;
  postingAt: string;
  teamName: string | null;
  destination: string | null;
  writeOff: boolean;
  reason: string | null;
  itemCount: number;
  units: number;
  totalValue: number;
  createdBy: string | null;
};

export type ManufacturingRequestRow = {
  id: string;
  name: string;
  status: string;
  teamName: string | null;
  storeName: string | null;
  sourceWarehouse: string;
  lineCount: number;
  requestedQty: number;
  requestedBy: string | null;
  decidedBy: string | null;
  createdAt: string;
};

export type AllocationRow = {
  id: string;
  name: string;
  postingAt: string;
  departmentName: string | null;
  fromWarehouse: string | null;
  toWarehouse: string | null;
  itemCount: number;
  units: number;
  totalValue: number;
  createdBy: string | null;
};

export type AllocationAnalytics = {
  total: number;
  units: number;
  totalValue: number;
  teams: number;
  thisMonthValue: number;
  thisMonthCount: number;
  momDeltaPct: number | null;
  avgValue: number;
  series: { name: string; value: number }[];
  topTeams: { name: string; value: number; units: number }[];
  topItems: { name: string; qty: number; value: number }[];
};

export type AllocationLine = {
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  qty: number;
  valuationRate: number;
  amount: number;
};

export type AllocationDetail = {
  id: string;
  name: string;
  postingAt: string;
  departmentName: string | null;
  fromWarehouse: string | null;
  toWarehouse: string | null;
  remarks: string | null;
  createdBy: string | null;
  units: number;
  totalValue: number;
  lines: AllocationLine[];
};
