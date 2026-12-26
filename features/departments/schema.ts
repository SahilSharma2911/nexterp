import { z } from "zod";

// A department's access level IS a login Role. Every member inherits it, so
// access is decided by which team you're on — no separate role picker.
export const ACCESS_LEVELS = [
  { value: "ADMIN", label: "Management", hint: "Full access + user management" },
  { value: "DIRECTOR", label: "Oversight", hint: "Read-only across all modules" },
  { value: "PRODUCTION", label: "Production", hint: "Manufacturing & BoMs" },
  { value: "STORE", label: "Store / Inventory", hint: "Stock, receipts, damage" },
  { value: "RND", label: "R&D", hint: "Product design + purchasing" },
  { value: "SELLING", label: "Sales", hint: "Sales orders, customers & delivery" },
  { value: "ACCOUNTS", label: "Finance", hint: "Invoices, payments, ledgers" },
  { value: "CRM", label: "CRM", hint: "Leads, follow-ups, test drives, customers" },
] as const;
export const ACCESS_ROLES = ACCESS_LEVELS.map((a) => a.value) as [
  string,
  ...string[],
];
export type AccessRole = (typeof ACCESS_LEVELS)[number]["value"];

export const ACCESS_ROLE_LABELS: Record<string, string> = Object.fromEntries(
  ACCESS_LEVELS.map((a) => [a.value, a.label]),
);

export const departmentFormSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  accessRole: z.enum(ACCESS_ROLES),
  imageUrl: z.string().optional().nullable(),
  managerId: z.string().uuid().optional().nullable().or(z.literal("")),
  // Second-in-charge who runs the team's store/resources. Optional.
  coordinatorId: z.string().uuid().optional().nullable().or(z.literal("")),
  // The store a PRODUCTION team owns (a WIP warehouse). Optional.
  warehouseId: z.string().uuid().optional().nullable().or(z.literal("")),
  memberIds: z.array(z.string().uuid()),
  disabled: z.boolean(),
});

export type DepartmentFormValues = z.infer<typeof departmentFormSchema>;

export const emptyDepartment: DepartmentFormValues = {
  name: "",
  accessRole: "PRODUCTION",
  imageUrl: null,
  managerId: "",
  coordinatorId: "",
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
  accessRole: string;
  imageUrl: string | null;
  managerId: string | null;
  managerName: string | null;
  coordinatorId: string | null;
  coordinatorName: string | null;
  warehouseId: string | null;
  warehouseName: string | null;
  memberCount: number;
  disabled: boolean;
};

export type DepartmentDetail = DepartmentListItem & {
  managerEmail: string | null;
  coordinatorEmail: string | null;
  members: DepartmentMember[];
};

export type DepartmentOption = {
  id: string;
  name: string;
  accessRole: string;
};

export type DepartmentsTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
