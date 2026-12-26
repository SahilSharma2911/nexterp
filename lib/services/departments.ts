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
// The department form sets only the team itself — name, access level, photo,
// store, disabled. Its people (manager / coordinator / members) are owned by
// the Users screen (each person picks their team + post), so we never write
// managerId / coordinatorId / membership from here.
function toData(v: DepartmentFormValues) {
  return {
    name: v.name.trim(),
    accessRole: v.accessRole as Prisma.DepartmentCreateInput["accessRole"],
    imageUrl: v.imageUrl?.trim() || null,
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
  return toItem(await reload(id));
}

async function reload(id: string): Promise<Row> {
  return prisma.department.findUniqueOrThrow({ where: { id }, include });
}

export async function deleteDepartment(id: string): Promise<void> {
  // Members simply lose the link (onDelete: SetNull), so this is always safe.
  const dept = await prisma.department.findUnique({
    where: { id },
    select: { warehouseId: true },
  });
  await prisma.department.delete({ where: { id } });
  // Tidy up the team's auto-created production store so it doesn't linger as an
  // orphan — only if it's a WIP store with no stock history.
  if (dept?.warehouseId) {
    const wh = await prisma.warehouse.findUnique({
      where: { id: dept.warehouseId },
      select: { warehouseType: true },
    });
    const isWip = wh?.warehouseType === "Work In Progress" || wh?.warehouseType === "WIP";
    if (isWip) {
      const [bins, sle] = await Promise.all([
        prisma.bin.count({ where: { warehouseId: dept.warehouseId } }),
        prisma.stockLedgerEntry.count({ where: { warehouseId: dept.warehouseId } }),
      ]);
      if (bins === 0 && sle === 0)
        await prisma.warehouse.delete({ where: { id: dept.warehouseId } });
    }
  }
}
