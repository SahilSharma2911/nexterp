import { z } from "zod";

export const DEPARTMENT_TYPES = [
  "PRODUCTION",
  "SERVICE",
  "QUALITY",
  "FINANCE",
  "OTHER",
] as const;
export type DepartmentType = (typeof DEPARTMENT_TYPES)[number];

export const DEPARTMENT_TYPE_LABELS: Record<DepartmentType, string> = {
  PRODUCTION: "Production",
  SERVICE: "Service",
  QUALITY: "Quality",
  FINANCE: "Finance",
  OTHER: "Other",
};

export const departmentFormSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  type: z.enum(DEPARTMENT_TYPES),
  managerId: z.string().uuid().optional().nullable().or(z.literal("")),
  // The store a PRODUCTION team owns (a WIP warehouse). Optional.
  warehouseId: z.string().uuid().optional().nullable().or(z.literal("")),
  memberIds: z.array(z.string().uuid()),
  disabled: z.boolean(),
});

export type DepartmentFormValues = z.infer<typeof departmentFormSchema>;

export const emptyDepartment: DepartmentFormValues = {
  name: "",
  type: "PRODUCTION",
  managerId: "",
  warehouseId: "",
  memberIds: [],
  disabled: false,
};

export type DepartmentMember = {
  id: string;
  name: string;
  email: string;
  role: string;
};

export type DepartmentListItem = {
  id: string;
  name: string;
  type: DepartmentType;
  managerId: string | null;
  managerName: string | null;
  warehouseId: string | null;
  warehouseName: string | null;
  memberCount: number;
  disabled: boolean;
};

export type DepartmentDetail = DepartmentListItem & {
  members: DepartmentMember[];
};

export type DepartmentOption = {
  id: string;
  name: string;
  type: DepartmentType;
};

export type DepartmentsTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
