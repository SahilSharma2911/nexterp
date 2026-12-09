import { z } from "zod";
import { WARRANTY_COMPONENTS } from "@/modules/dms/warranties/schema";

export { COMPONENT_LABELS } from "@/modules/dms/warranties/schema";

export const FAULT_SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type FaultSeverity = (typeof FAULT_SEVERITIES)[number];
export const SEVERITY_LABELS: Record<FaultSeverity, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  CRITICAL: "Critical",
};

// component is optional → "" means none
export const faultCodeFormSchema = z.object({
  code: z.string().trim().min(1, "Code is required"),
  description: z.string().trim().min(1, "Description is required"),
  component: z.string().optional().nullable(),
  category: z.string().trim().optional().nullable(),
  severity: z.enum(FAULT_SEVERITIES),
  coverageCategory: z.string().trim().optional().nullable(),
  applicableModels: z.string().trim().optional().nullable(), // comma-separated
  oemResponsible: z.boolean(),
  eligibilityNote: z.string().trim().optional().nullable(),
  active: z.boolean(),
});
export type FaultCodeFormValues = z.infer<typeof faultCodeFormSchema>;

export const emptyFaultCode: FaultCodeFormValues = {
  code: "",
  description: "",
  component: "",
  category: "",
  severity: "MEDIUM",
  coverageCategory: "",
  applicableModels: "",
  oemResponsible: false,
  eligibilityNote: "",
  active: true,
};

export type FaultCode = {
  id: string;
  code: string;
  description: string;
  component: string | null;
  category: string | null;
  severity: FaultSeverity;
  coverageCategory: string | null;
  applicableModels: string[];
  oemResponsible: boolean;
  eligibilityNote: string | null;
  active: boolean;
  createdAt: string;
};

export { WARRANTY_COMPONENTS };
