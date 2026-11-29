import { z } from "zod";

export const planLineSchema = z.object({
  itemId: z.string().min(1, "Select a finished item"),
  bomId: z.string().optional().nullable(),
  qty: z.number().positive("Qty must be > 0"),
});

export const planFormSchema = z.object({
  fromDate: z.string().optional().nullable(),
  toDate: z.string().optional().nullable(),
  remarks: z.string().trim().optional(),
  items: z.array(planLineSchema).min(1, "Add at least one line"),
});

export type PlanFormValues = z.infer<typeof planFormSchema>;

export const emptyPlanLine = { itemId: "", bomId: "", qty: 1 };
export const emptyPlan: PlanFormValues = {
  fromDate: "",
  toDate: "",
  remarks: "",
  items: [{ ...emptyPlanLine }],
};

export type PlanLine = {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  bomId: string | null;
  bomName: string | null;
  qty: number;
  workOrderId: string | null;
  workOrderName: string | null;
};

export type PlanRequirement = {
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  required: number;
  available: number;
  shortage: number;
  shortageValue: number;
};

export type PlanListItem = {
  id: string;
  name: string;
  status: string;
  lineCount: number;
  generatedCount: number;
  fromDate: string | null;
  toDate: string | null;
};

export type PlanDetail = {
  id: string;
  name: string;
  status: string;
  fromDate: string | null;
  toDate: string | null;
  remarks: string | null;
  items: PlanLine[];
  requirements: PlanRequirement[];
  anyShortage: boolean;
  totalShortageValue: number;
  generatedCount: number;
  totalLines: number;
};

export type PlansTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
