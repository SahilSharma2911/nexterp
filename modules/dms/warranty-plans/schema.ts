import { z } from "zod";
import { WARRANTY_COMPONENTS } from "@/modules/dms/warranties/schema";

export { WARRANTY_COMPONENTS, COMPONENT_LABELS } from "@/modules/dms/warranties/schema";
export type { WarrantyComponent } from "@/modules/dms/warranties/schema";

export const planCoverageSchema = z.object({
  component: z.enum(WARRANTY_COMPONENTS),
  months: z.number().int().min(1, "At least 1 month"),
  kmLimit: z.number().int().min(0).optional().nullable(),
  soHThreshold: z.number().min(0).max(100).optional().nullable(),
  claimablePct: z.number().min(0).max(100),
  transferable: z.boolean(),
  notes: z.string().trim().optional().nullable(),
});

export const warrantyPlanFormSchema = z.object({
  code: z.string().trim().min(1, "Code is required"),
  name: z.string().trim().min(1, "Name is required"),
  description: z.string().trim().optional().nullable(),
  active: z.boolean(),
  coverages: z.array(planCoverageSchema).min(1, "Add at least one coverage"),
});

export type WarrantyPlanFormValues = z.infer<typeof warrantyPlanFormSchema>;
export type PlanCoverageValues = z.infer<typeof planCoverageSchema>;

export const emptyPlanCoverage: PlanCoverageValues = {
  component: "BATTERY",
  months: 60,
  kmLimit: null,
  soHThreshold: null,
  claimablePct: 100,
  transferable: false,
  notes: "",
};

export const emptyWarrantyPlan: WarrantyPlanFormValues = {
  code: "",
  name: "",
  description: "",
  active: true,
  coverages: [emptyPlanCoverage],
};

export type WarrantyPlanCoverage = {
  id: string;
  component: string;
  months: number;
  kmLimit: number | null;
  soHThreshold: number | null;
  claimablePct: number;
  transferable: boolean;
  notes: string | null;
};

export type WarrantyPlan = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  active: boolean;
  coverageCount: number;
  coverages?: WarrantyPlanCoverage[]; // detail view only
  createdAt: string;
};

export type WarrantyPlanOption = { id: string; code: string; name: string };

export type WarrantyPlansTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
