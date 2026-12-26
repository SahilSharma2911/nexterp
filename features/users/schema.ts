import { z } from "zod";
import { ROLE_VALUES, type Role } from "@/lib/permissions";
import { CRM_ROLES } from "@/lib/crm-access";

export { ROLES } from "@/lib/permissions";

const roleEnum = z.enum(ROLE_VALUES);

// Shared base. Password rules differ between create and edit, so each exposes
// its own schema.
const base = {
  name: z.string().trim().min(1, "Name is required"),
  email: z
    .string()
    .trim()
    .min(1, "Email is required")
    .email("Enter a valid email"),
  role: roleEnum,
  disabled: z.boolean(),
  // Required only for DEALER logins — scopes the portal to one dealer. Enforced
  // in the service (a DEALER with no dealer is rejected).
  dealerId: z.string().uuid().optional().or(z.literal("")),
  // External onboarding: create a new dealer/distributor inline with the login.
  // Party type + its essentials; the full business profile is edited later.
  dealerPartyType: z.enum(["DEALER", "DISTRIBUTOR"]).optional(),
  dealerName: z.string().trim().optional(),
  dealerCode: z.string().trim().optional(),
  parentDistributorId: z.string().uuid().optional().nullable().or(z.literal("")),
  // Internal staff belong to a department, which decides their access (role).
  departmentId: z.string().uuid().optional().nullable().or(z.literal("")),
  // Position within the department: a plain member, its manager, or its
  // coordinator (second-in-charge who runs the team's store/resources).
  position: z.enum(["member", "manager", "coordinator"]).optional(),
  // CRM hierarchy role + region (PRD §3). Omitted = keep what's stored.
  crmRole: z.enum(CRM_ROLES).optional().nullable().or(z.literal("")),
  regionId: z.string().uuid().optional().nullable().or(z.literal("")),
};

export const userCreateSchema = z.object({
  ...base,
  // Blank = auto-generate a strong temporary password (shown once on create).
  password: z
    .string()
    .refine((v) => v === "" || v.length >= 6, "Password must be at least 6 characters")
    .optional(),
});

export const userUpdateSchema = z.object({
  ...base,
  // Blank = keep the current password.
  password: z
    .string()
    .refine((v) => v === "" || v.length >= 6, "Password must be at least 6 characters"),
});

// The form reuses the update schema (password optional); create-time requirement
// is enforced in the component.
export const userFormSchema = userUpdateSchema;

export type UserCreateValues = z.infer<typeof userCreateSchema>;
export type UserUpdateValues = z.infer<typeof userUpdateSchema>;
export type UserFormValues = z.infer<typeof userFormSchema>;

export const emptyUser: UserFormValues = {
  name: "",
  email: "",
  role: "VIEWER",
  password: "",
  disabled: false,
  dealerId: "",
  dealerPartyType: "DEALER",
  dealerName: "",
  dealerCode: "",
  parentDistributorId: "",
  departmentId: "",
  position: "member",
  crmRole: "",
  regionId: "",
};

export type UserRow = {
  id: string;
  name: string;
  email: string;
  role: Role;
  disabled: boolean;
  dealerId: string | null;
  dealerName?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  isDepartmentManager?: boolean;
  isDepartmentCoordinator?: boolean;
  crmRole?: string | null;
  regionId?: string | null;
  avatarUrl: string | null;
  bannerUrl: string | null;
  // False for a dealership that has no portal login yet (shown as a mapped row).
  hasLogin: boolean;
  createdAt: string;
};

// Returned on create — carries the generated temp password once (when the admin
// left the password blank) so the UI can show it a single time.
export type UserCreated = UserRow & { tempPassword?: string };

export type UsersTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
