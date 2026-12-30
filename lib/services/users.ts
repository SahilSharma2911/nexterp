import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashPassword, generateTempPassword } from "@/lib/auth";
import type { Role } from "@/lib/permissions";
import type { ListParams, ListResponse } from "@/lib/api-list";
import type {
  UserCreateValues,
  UserCreated,
  UserRow,
  UserUpdateValues,
} from "@/features/users/schema";

const WITH_DEALER = {
  dealer: { select: { name: true } },
  department: { select: { id: true, name: true, managerId: true, coordinatorId: true } },
} as const;
type Row = Prisma.UserGetPayload<{ include: typeof WITH_DEALER }>;

function toRow(r: Row): UserRow {
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    role: r.role,
    disabled: r.disabled,
    dealerId: r.dealerId ?? null,
    dealerName: r.dealer?.name ?? null,
    departmentId: r.departmentId ?? null,
    departmentName: r.department?.name ?? null,
    isDepartmentManager: !!r.department && r.department.managerId === r.id,
    isDepartmentCoordinator: !!r.department && r.department.coordinatorId === r.id,
    crmRole: r.crmRole ?? null,
    regionId: r.regionId ?? null,
    avatarUrl: r.avatarUrl ?? null,
    bannerUrl: r.bannerUrl ?? null,
    hasLogin: true,
    createdAt: r.createdAt.toISOString(),
  };
}

// DEALER logins must be tied to exactly one dealer; every other role is never
// dealer-scoped (so switching a user away from DEALER clears the link).
function resolveDealerId(role: Role, dealerId?: string): string | null {
  if (role === "DEALER") {
    if (!dealerId) throw new Error("Pick a dealer for a Dealer Portal login");
    return dealerId;
  }
  return null;
}

const DEALER_CRM_ROLES = new Set(["DEALER_OWNER", "DEALER_MANAGER", "SALES_MANAGER", "SALES_EXECUTIVE"]);

// CRM role ↔ login role / dealer / region must agree (PRD §3.2):
// dealership roles only on dealer logins, a regional manager needs a region.
function resolveCrm(
  role: Role,
  v: { crmRole?: string | null; regionId?: string | null },
  current?: { crmRole: string | null; regionId: string | null },
): { crmRole: string | null; regionId: string | null } {
  let crmRole = v.crmRole === undefined ? (current?.crmRole ?? null) : v.crmRole || null;
  const regionId = v.regionId === undefined ? (current?.regionId ?? null) : v.regionId || null;
  // A kept-over CRM role that no longer fits the new login role is dropped
  // (e.g. a dealer login moved to staff), rather than blocking the save.
  if (v.crmRole === undefined && crmRole && DEALER_CRM_ROLES.has(crmRole) !== (role === "DEALER")) crmRole = null;
  if (!crmRole) return { crmRole: null, regionId: null };
  if (DEALER_CRM_ROLES.has(crmRole) && role !== "DEALER")
    throw new Error("Dealership CRM roles (owner / manager / sales) need a Dealer Portal login");
  if (!DEALER_CRM_ROLES.has(crmRole) && role === "DEALER")
    throw new Error("A Dealer Portal login can only hold a dealership CRM role");
  // A Seeka sales manager looks after a region, or just the dealers central
  // puts them on (Dealer Performance → Sales manager) — the region is optional.
  if (crmRole === "REGIONAL_MANAGER") return { crmRole, regionId };
  return { crmRole, regionId: null };
}

// When a salesperson leaves (disabled / deleted / moved), their open leads go
// back to the dealership to reassign — history stays (PRD §6.5).
async function releaseLeadsOf(userId: string) {
  const leads = await prisma.lead.findMany({
    where: { salespersonId: userId, status: { notIn: ["CONVERTED", "LOST"] } },
    select: { id: true, dealerId: true },
  });
  if (!leads.length) return;
  await prisma.lead.updateMany({ where: { id: { in: leads.map((l) => l.id) } }, data: { salespersonId: null } });
  const byDealer = new Map<string, number>();
  for (const l of leads) if (l.dealerId) byDealer.set(l.dealerId, (byDealer.get(l.dealerId) ?? 0) + 1);
  const { notify } = await import("@/lib/services/crm-notifications");
  for (const [dealerId, n] of byDealer)
    await notify({
      event: "LeadsNeedReassignment", dealerId, central: false, severity: "ACTION",
      message: `${n} open lead${n === 1 ? "" : "s"} lost their salesperson — reassign them from My Leads`,
    });
}

export type UserOption = { id: string; name: string; email: string; role: string };

// Internal staff logins (no dealer-portal accounts) for manager/member pickers.
export async function userOptions(): Promise<UserOption[]> {
  const rows = await prisma.user.findMany({
    where: { disabled: false, role: { not: "DEALER" } },
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true, role: true },
  });
  return rows;
}

export async function listUsers(
  p: ListParams,
): Promise<ListResponse<UserRow>> {
  // Shows ALL end users — staff AND dealer-portal logins — PLUS every dealership
  // that has no login yet (mapped as a "Dealer Portal · No login" row that links
  // to its dealership). A dealer is a user, logged-in or not. Combined in memory
  // then paginated (the roster is small).
  const q = p.search?.trim().toLowerCase();
  const matchesSearch = (name: string, email: string) =>
    !q || name.toLowerCase().includes(q) || email.toLowerCase().includes(q);

  const [users, dealersNoLogin] = await Promise.all([
    prisma.user.findMany({ include: WITH_DEALER }),
    prisma.dealer.findMany({
      where: { users: { none: {} } },
      select: { id: true, name: true, logoUrl: true, disabled: true, createdAt: true },
    }),
  ]);

  const userRows: UserRow[] = users.filter((u) => matchesSearch(u.name, u.email)).map(toRow);
  const dealerRows: UserRow[] = dealersNoLogin
    .filter((d) => matchesSearch(d.name, ""))
    .map((d) => ({
      id: `dealer:${d.id}`,
      name: d.name,
      email: "",
      role: "DEALER" as Role,
      disabled: d.disabled,
      dealerId: d.id,
      dealerName: d.name,
      avatarUrl: d.logoUrl ?? null,
      bannerUrl: null,
      hasLogin: false,
      createdAt: d.createdAt.toISOString(),
    }));

  const all = [...userRows, ...dealerRows].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt),
  );
  const total = all.length;
  const start = (p.page - 1) * p.limit;
  return { rows: all.slice(start, start + p.limit), total, page: p.page, limit: p.limit };
}

export async function getUserById(id: string): Promise<UserRow | null> {
  const r = await prisma.user.findUnique({ where: { id }, include: WITH_DEALER });
  return r ? toRow(r) : null;
}

// Internal staff inherit their login role from the department they're on
// (Management → ADMIN, Production → PRODUCTION, …). A dealer login keeps DEALER.
// The chosen `v.role` is only trusted for a dealer; everyone else is derived.
async function effectiveRole(v: { role: Role; departmentId?: string | null }): Promise<Role> {
  if (v.role === "DEALER") return "DEALER";
  if (!v.departmentId) return v.role;
  const dept = await prisma.department.findUnique({
    where: { id: v.departmentId },
    select: { accessRole: true },
  });
  return (dept?.accessRole as Role) ?? v.role;
}

// Reflect the "Manager" position onto the department: make this user its
// manager, or step them down if they were manager and are no longer.
async function syncDepartmentRole(
  userId: string,
  departmentId: string | null,
  position: "member" | "manager" | "coordinator" | undefined,
) {
  const pos = position ?? "member";
  // Step down from any department this user leads but shouldn't — every one
  // (when not holding that post), or all but the target (when they do).
  await prisma.department.updateMany({
    where: {
      managerId: userId,
      ...(pos === "manager" && departmentId ? { id: { not: departmentId } } : {}),
    },
    data: { managerId: null },
  });
  await prisma.department.updateMany({
    where: {
      coordinatorId: userId,
      ...(pos === "coordinator" && departmentId ? { id: { not: departmentId } } : {}),
    },
    data: { coordinatorId: null },
  });
  // Promote them to the chosen post in the target department.
  if (departmentId && pos === "manager")
    await prisma.department.update({ where: { id: departmentId }, data: { managerId: userId } });
  if (departmentId && pos === "coordinator")
    await prisma.department.update({ where: { id: departmentId }, data: { coordinatorId: userId } });
}

export async function createUser(v: UserCreateValues): Promise<UserCreated> {
  const email = v.email.trim().toLowerCase();
  const dupe = await prisma.user.findUnique({ where: { email } });
  if (dupe) throw new Error(`A user with email ${email} already exists`);
  // Blank password → generate a temporary one and hand it back once.
  const generated = v.password ? null : generateTempPassword();
  const password = v.password || generated!;
  const role = await effectiveRole(v);
  const departmentId = role === "DEALER" ? null : v.departmentId || null;
  const r = await prisma.user.create({
    data: {
      name: v.name.trim(),
      email,
      role,
      disabled: v.disabled,
      dealerId: resolveDealerId(role, v.dealerId || undefined),
      departmentId,
      ...resolveCrm(role, v),
      passwordHash: await hashPassword(password),
    },
    include: WITH_DEALER,
  });
  await syncDepartmentRole(r.id, departmentId, v.position);
  return { ...toRow(await prisma.user.findUniqueOrThrow({ where: { id: r.id }, include: WITH_DEALER })), tempPassword: generated ?? undefined };
}

export async function updateUser(
  id: string,
  v: UserUpdateValues,
): Promise<UserRow> {
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) throw new Error("User not found");

  const email = v.email.trim().toLowerCase();
  if (email !== existing.email) {
    const dupe = await prisma.user.findUnique({ where: { email } });
    if (dupe) throw new Error(`A user with email ${email} already exists`);
  }

  // Role is derived from the department for staff (DEALER keeps its own).
  const role = await effectiveRole(v);
  const departmentId = role === "DEALER" ? null : v.departmentId || null;
  const data: Prisma.UserUpdateInput = {
    name: v.name.trim(),
    email,
    role,
    disabled: v.disabled,
    dealer:
      role === "DEALER"
        ? { connect: { id: resolveDealerId(role, v.dealerId || undefined)! } }
        : { disconnect: true },
    department: departmentId
      ? { connect: { id: departmentId } }
      : { disconnect: true },
  };
  const crm = resolveCrm(role, v, existing);
  data.crmRole = crm.crmRole;
  data.region = crm.regionId ? { connect: { id: crm.regionId } } : { disconnect: true };
  if (v.password) data.passwordHash = await hashPassword(v.password);

  await prisma.user.update({ where: { id }, data });
  await syncDepartmentRole(id, departmentId, v.position);
  const r = await prisma.user.findUniqueOrThrow({ where: { id }, include: WITH_DEALER });
  const newDealer = role === "DEALER" ? (v.dealerId || null) : null;
  if (v.disabled || newDealer !== existing.dealerId) await releaseLeadsOf(id);
  return toRow(r);
}

export async function deleteUser(id: string): Promise<void> {
  await releaseLeadsOf(id);
  await prisma.user.delete({ where: { id } });
}
