import { prisma } from "@/lib/prisma";
import {
  AREA_VALUES,
  ROLES,
  defaultNavAreas,
  defaultWriteAreas,
  type Area,
  type Role,
} from "@/lib/permissions";

// DB-backed, admin-editable per-module access matrix. ADMIN is always full
// access and is never stored or editable. A missing (role, area) row falls back
// to the built-in default. The matrix is small (≤ roles × areas) so it's cached
// in memory with a short TTL to avoid a query on every login.

export type AreaPerm = { canNav: boolean; canWrite: boolean };
export type RoleMatrix = Record<string, Record<string, AreaPerm>>;

// Only the assignable roles appear in the editable matrix (ADMIN is always
// full). Legacy/hidden roles still resolve via built-in defaults (defaultsFor).
const EDITABLE_ROLES = ROLES.map((r) => r.value).filter(
  (r) => r !== "ADMIN",
) as Role[];

let cache: { matrix: RoleMatrix; at: number } | null = null;
const TTL_MS = 15_000;

function defaultsFor(role: Role): Record<string, AreaPerm> {
  const nav = new Set(defaultNavAreas(role));
  const write = new Set(defaultWriteAreas(role));
  const out: Record<string, AreaPerm> = {};
  for (const a of AREA_VALUES)
    out[a] = { canNav: nav.has(a), canWrite: write.has(a) };
  return out;
}

async function loadMatrix(): Promise<RoleMatrix> {
  const rows = await prisma.rolePermission.findMany();
  const byRole = new Map<string, Map<string, AreaPerm>>();
  for (const r of rows) {
    if (!byRole.has(r.role)) byRole.set(r.role, new Map());
    byRole.get(r.role)!.set(r.area, { canNav: r.canNav, canWrite: r.canWrite });
  }
  const matrix: RoleMatrix = {};
  for (const role of EDITABLE_ROLES) {
    const defaults = defaultsFor(role);
    const stored = byRole.get(role);
    matrix[role] = {};
    for (const a of AREA_VALUES)
      matrix[role][a] = stored?.get(a) ?? defaults[a];
  }
  return matrix;
}

export async function getRoleMatrix(force = false): Promise<RoleMatrix> {
  const now = Date.now();
  if (!force && cache && now - cache.at < TTL_MS) return cache.matrix;
  const matrix = await loadMatrix();
  cache = { matrix, at: now };
  return matrix;
}

// Effective permission arrays for a role — what gets baked into the session at
// login. ADMIN gets everything.
export async function effectivePerms(
  role: Role,
): Promise<{ w: Area[]; n: Area[] }> {
  if (role === "ADMIN") return { w: [...AREA_VALUES], n: [...AREA_VALUES] };
  const matrix = await getRoleMatrix();
  const row = matrix[role] ?? defaultsFor(role);
  const w: Area[] = [];
  const n: Area[] = [];
  for (const a of AREA_VALUES) {
    if (row[a]?.canWrite) w.push(a as Area);
    if (row[a]?.canNav) n.push(a as Area);
  }
  return { w, n };
}

export async function saveRoleMatrix(
  updates: { role: string; area: string; canNav: boolean; canWrite: boolean }[],
): Promise<void> {
  const valid = updates.filter(
    (u) =>
      EDITABLE_ROLES.includes(u.role as Role) &&
      AREA_VALUES.includes(u.area as Area),
  );
  await prisma.$transaction(
    valid.map((u) =>
      prisma.rolePermission.upsert({
        where: { role_area: { role: u.role as Role, area: u.area } },
        update: { canNav: u.canNav, canWrite: u.canWrite },
        create: {
          role: u.role as Role,
          area: u.area,
          canNav: u.canNav,
          canWrite: u.canWrite,
        },
      }),
    ),
  );
  cache = null; // force reload on next read
}

export async function resetRoleMatrix(): Promise<void> {
  await prisma.rolePermission.deleteMany();
  cache = null;
}
