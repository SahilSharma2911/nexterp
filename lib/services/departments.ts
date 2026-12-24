import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import type {
  DepartmentDetail,
  DepartmentFormValues,
  DepartmentListItem,
  DepartmentOption,
} from "@/features/departments/schema";

const SORTABLE = ["name", "accessRole", "createdAt"] as const;

const include = {
  manager: { select: { name: true, email: true } },
  coordinator: { select: { name: true, email: true } },
  warehouse: { select: { warehouseName: true } },
  _count: { select: { members: true } },
} satisfies Prisma.DepartmentInclude;

type Row = Prisma.DepartmentGetPayload<{ include: typeof include }>;

function toItem(r: Row): DepartmentListItem {
  return {
    id: r.id,
    name: r.name,
    accessRole: r.accessRole,
    imageUrl: r.imageUrl,
    managerId: r.managerId,
    managerName: r.manager?.name ?? null,
    coordinatorId: r.coordinatorId,
    coordinatorName: r.coordinator?.name ?? null,
    warehouseId: r.warehouseId,
    warehouseName: r.warehouse?.warehouseName ?? null,
    memberCount: r._count.members,
    disabled: r.disabled,
  };
}

export async function listDepartments(
  p: ListParams,
): Promise<ListResponse<DepartmentListItem>> {
  const where: Prisma.DepartmentWhereInput = p.search
    ? { name: { contains: p.search, mode: "insensitive" } }
    : {};
  const orderBy = parseSort(p.sort, SORTABLE, { name: "asc" });
  const [rows, total] = await Promise.all([
    prisma.department.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include,
    }),
    prisma.department.count({ where }),
  ]);
  return { rows: rows.map(toItem), total, page: p.page, limit: p.limit };
}

export async function departmentOptions(): Promise<DepartmentOption[]> {
  const rows = await prisma.department.findMany({
    where: { disabled: false },
    orderBy: { name: "asc" },
    select: { id: true, name: true, accessRole: true },
  });
  return rows.map((r) => ({ id: r.id, name: r.name, accessRole: r.accessRole }));
}

export async function getDepartment(id: string): Promise<DepartmentDetail | null> {
  const r = await prisma.department.findUnique({
    where: { id },
    include: {
      ...include,
      members: {
        orderBy: { name: "asc" },
        select: { id: true, name: true, email: true, role: true },
      },
    },
  });
  if (!r) return null;
  return {
    ...toItem(r),
    managerEmail: r.manager?.email ?? null,
    coordinatorEmail: r.coordinator?.email ?? null,
    members: r.members,
  };
}

// The current user's own department (self-service, read-only view). A user is
// linked via membership (User.departmentId), or by being the manager /
// coordinator. Returns null if they're not on any team.
export async function getMyDepartment(
  userId: string,
): Promise<DepartmentDetail | null> {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      departmentId: true,
      managedDepartments: { select: { id: true }, take: 1 },
      coordinatedDepartments: { select: { id: true }, take: 1 },
    },
  });
  const deptId =
    u?.departmentId ??
    u?.managedDepartments[0]?.id ??
    u?.coordinatedDepartments[0]?.id ??
    null;
  return deptId ? getDepartment(deptId) : null;
}

// Reassign exactly `memberIds` to this department: add the new ones, drop anyone
// previously here who isn't listed. Runs in one transaction so membership never
// half-updates. The manager is implicitly a member too.
async function syncMembers(
  deptId: string,
  memberIds: string[],
  managerId?: string | null,
  coordinatorId?: string | null,
) {
  const want = new Set(memberIds);
  if (managerId) want.add(managerId);
  if (coordinatorId) want.add(coordinatorId);
  const ids = [...want];
  await prisma.$transaction([
    // Drop anyone currently in this dept who shouldn't be.
    prisma.user.updateMany({
      where: { departmentId: deptId, id: { notIn: ids.length ? ids : ["00000000-0000-0000-0000-000000000000"] } },
      data: { departmentId: null },
    }),
    // Attach the wanted set.
    ...(ids.length
      ? [prisma.user.updateMany({ where: { id: { in: ids } }, data: { departmentId: deptId } })]
      : []),
  ]);
}

function toData(v: DepartmentFormValues) {
  return {
    name: v.name.trim(),
    accessRole: v.accessRole as Prisma.DepartmentCreateInput["accessRole"],
    imageUrl: v.imageUrl?.trim() || null,
    managerId: v.managerId || null,
    coordinatorId: v.coordinatorId || null,
    warehouseId: v.accessRole === "PRODUCTION" ? v.warehouseId || null : null,
    disabled: v.disabled,
  };
}

// A production team always owns a store (a WIP warehouse) so it can hold granted
// materials and build Work Orders from it. If none is linked, auto-create one —
// so creating a Production department is all it takes to get a working team.
export async function ensureProductionStore(
  accessRole: string,
  name: string,
  warehouseId: string | null,
): Promise<string | null> {
  if (accessRole !== "PRODUCTION") return null;
  if (warehouseId) return warehouseId;
  const storeName = /production/i.test(name)
    ? `${name} Store`
    : `Production · ${name}`;
  const existing = await prisma.warehouse.findUnique({
    where: { warehouseName: storeName },
  });
  if (existing) return existing.id;
  const w = await prisma.warehouse.create({
    data: {
      warehouseName: storeName,
      warehouseType: "Work In Progress",
      warehouseKind: "Factory",
    },
    select: { id: true },
  });
  return w.id;
}

export async function createDepartment(v: DepartmentFormValues): Promise<DepartmentListItem> {
  const name = v.name.trim();
  const dupe = await prisma.department.findUnique({ where: { name } });
  if (dupe) throw new Error(`Department "${name}" already exists`);
  const data = toData(v);
  data.warehouseId = await ensureProductionStore(v.accessRole, name, data.warehouseId);
  const r = await prisma.department.create({ data, include });
  await syncMembers(r.id, v.memberIds, v.managerId, v.coordinatorId);
  return toItem(await reload(r.id));
}

export async function updateDepartment(
  id: string,
  v: DepartmentFormValues,
): Promise<DepartmentListItem> {
  const existing = await prisma.department.findUnique({ where: { id } });
  if (!existing) throw new Error("Department not found");
  const name = v.name.trim();
  if (name !== existing.name) {
    const dupe = await prisma.department.findUnique({ where: { name } });
    if (dupe) throw new Error(`Department "${name}" already exists`);
  }
  const data = toData(v);
  data.warehouseId = await ensureProductionStore(v.accessRole, name, data.warehouseId);
  await prisma.department.update({ where: { id }, data });
  await syncMembers(id, v.memberIds, v.managerId, v.coordinatorId);
  return toItem(await reload(id));
}

async function reload(id: string): Promise<Row> {
  return prisma.department.findUniqueOrThrow({ where: { id }, include });
}

export async function deleteDepartment(id: string): Promise<void> {
  // Members simply lose the link (onDelete: SetNull), so this is always safe.
  await prisma.department.delete({ where: { id } });
}
