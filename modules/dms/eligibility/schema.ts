import { z } from "zod";
import { WARRANTY_COMPONENTS } from "@/modules/dms/warranties/schema";

export { COMPONENT_LABELS, WARRANTY_COMPONENTS } from "@/modules/dms/warranties/schema";

export const RESULT_LABELS: Record<string, string> = {
  ELIGIBLE: "Eligible",
  ELIGIBLE_REVIEW: "Eligible · manual review",
  CONDITIONAL: "Conditionally eligible",
  NOT_ELIGIBLE: "Not eligible",
  INSUFFICIENT: "Insufficient information",
};

export const runEligibilitySchema = z.object({
  vehicleId: z.string().min(1, "Pick a vehicle"),
  component: z.enum(WARRANTY_COMPONENTS),
  faultCode: z.string().trim().optional().nullable(),
  odometerKm: z.number().int().min(0).optional().nullable(),
  batterySoH: z.number().min(0).max(100).optional().nullable(),
});
export type RunEligibilityValues = z.infer<typeof runEligibilitySchema>;

export type EligibilityCheckItem = {
  key: string;
  label: string;
  status: "pass" | "fail" | "warn" | "na";
  detail: string;
};

export type EligibilityRunResult = {
  id: string;
  name: string;
  result: string;
  note: string;
  checks: EligibilityCheckItem[];
  vin: string;
  model: string;
};

export type EligibilityCheckRow = {
  id: string;
  name: string;
  vin: string;
  model: string;
  component: string | null;
  faultCode: string | null;
  result: string;
  createdAt: string;
};
