import { prisma } from "@/lib/prisma";
import {
  AREA_VALUES,
  FEATURE_VALUES,
  ROLES,
  defaultApproveAreas,
  defaultNavAreas,
  defaultNavFeatures,
  defaultWriteAreas,
  featureArea,
  type Area,
  type Feature,
  type Role,
} from "@/lib/permissions";
import { ACCESS_ROLE_LABELS } from "@/features/departments/schema";

// DB-backed, admin-editable per-module access matrix. ADMIN is always full
// access and is never stored or editable. A missing (role, area) row falls back
// to the built-in default. The matrix is small (≤ roles × areas) so it's cached
// in memory with a short TTL to avoid a query on every login.

export type AreaPerm = { canNav: boolean; canWrite: boolean; canApprove: boolean };
export type RoleMatrix = Record<string, Record<string, AreaPerm>>;
// role → feature key → canNav. Features refine nav visibility within an area.
export type FeatureMatrix = Record<string, Record<string, boolean>>;

// Only the assignable roles appear in the editable matrix (ADMIN is always
// full). Legacy/hidden roles still resolve via built-in defaults (defaultsFor).
const EDITABLE_ROLES = ROLES.map((r) => r.value).filter(
  (r) => r !== "ADMIN",
) as Role[];

let cache: { matrix: RoleMatrix; features: FeatureMatrix; at: number } | null = null;
const TTL_MS = 15_000;

function defaultsFor(role: Role): Record<string, AreaPerm> {
  const nav = new Set(defaultNavAreas(role));
  const write = new Set(defaultWriteAreas(role));
  const approve = new Set(defaultApproveAreas(role));
  const out: Record<string, AreaPerm> = {};
  for (const a of AREA_VALUES)
    out[a] = { canNav: nav.has(a), canWrite: write.has(a), canApprove: approve.has(a) };
  return out;
}

function defaultFeaturesFor(role: Role): Record<string, boolean> {
  const granted = new Set(defaultNavFeatures(role));
  const out: Record<string, boolean> = {};
  for (const f of FEATURE_VALUES) out[f] = granted.has(f);
  return out;
}

// Feature rows live in the same table with the feature key stored in `area`
// (namespaced "<area>:<key>", so they never collide with real area rows).
async function load(): Promise<{ matrix: RoleMatrix; features: FeatureMatrix }> {
  const rows = await prisma.rolePermission.findMany();
  const areaByRole = new Map<string, Map<string, AreaPerm>>();
  const featByRole = new Map<string, Map<string, boolean>>();
  for (const r of rows) {
    if (r.area.includes(":")) {
      if (!featByRole.has(r.role)) featByRole.set(r.role, new Map());
      featByRole.get(r.role)!.set(r.area, r.canNav);
    } else {
      if (!areaByRole.has(r.role)) areaByRole.set(r.role, new Map());
      areaByRole.get(r.role)!.set(r.area, {
        canNav: r.canNav,
        canWrite: r.canWrite,
        canApprove: r.canApprove,
      });
    }
  }
  const matrix: RoleMatrix = {};
  const features: FeatureMatrix = {};
  for (const role of EDITABLE_ROLES) {
    const defaults = defaultsFor(role);
    const stored = areaByRole.get(role);
    matrix[role] = {};
    for (const a of AREA_VALUES) matrix[role][a] = stored?.get(a) ?? defaults[a];

    const fDefaults = defaultFeaturesFor(role);
    const fStored = featByRole.get(role);
    features[role] = {};
    for (const f of FEATURE_VALUES)
      features[role][f] = fStored?.get(f) ?? fDefaults[f];
  }
  return { matrix, features };
}

async function getBoth(force = false) {
  const now = Date.now();
  if (!force && cache && now - cache.at < TTL_MS) return cache;
  const { matrix, features } = await load();
  cache = { matrix, features, at: now };
  return cache;
}

export async function getRoleMatrix(force = false): Promise<RoleMatrix> {
  return (await getBoth(force)).matrix;
}

export async function getFeatureMatrix(force = false): Promise<FeatureMatrix> {
  return (await getBoth(force)).features;
}

// Effective permission arrays for a role — what gets baked into the session at
// login. ADMIN gets everything.
export async function effectivePerms(
  role: Role,
): Promise<{ w: Area[]; n: Area[]; a: Area[]; f: Feature[] }> {
  if (role === "ADMIN")
    return {
      w: [...AREA_VALUES],
      n: [...AREA_VALUES],
      a: [...AREA_VALUES],
      f: [...FEATURE_VALUES],
    };
  const { matrix, features } = await getBoth();
  const row = matrix[role] ?? defaultsFor(role);
  const frow = features[role] ?? defaultFeaturesFor(role);
  const w: Area[] = [];
  const n: Area[] = [];
  const a: Area[] = [];
  for (const area of AREA_VALUES) {
    if (row[area]?.canWrite) w.push(area as Area);
    if (row[area]?.canNav) n.push(area as Area);
    if (row[area]?.canApprove) a.push(area as Area);
  }
  // A feature is granted only if its area is navigable AND the feature is on.
  const f = FEATURE_VALUES.filter(
    (feat) => row[featureArea(feat)]?.canNav && frow[feat],
  );
  return { w, n, a, f };
}

export async function saveRoleMatrix(
  updates: {
    role: string;
    area: string;
    canNav: boolean;
    canWrite: boolean;
    canApprove: boolean;
  }[],
): Promise<void> {
  const valid = updates.filter(
    (u) =>
      EDITABLE_ROLES.includes(u.role as Role) &&
      (AREA_VALUES.includes(u.area as Area) ||
        FEATURE_VALUES.includes(u.area as Feature)),
  );
  await prisma.$transaction(
    valid.map((u) =>
      prisma.rolePermission.upsert({
        where: { role_area: { role: u.role as Role, area: u.area } },
        update: { canNav: u.canNav, canWrite: u.canWrite, canApprove: u.canApprove },
        create: {
          role: u.role as Role,
          area: u.area,
          canNav: u.canNav,
          canWrite: u.canWrite,
          canApprove: u.canApprove,
        },
      }),
    ),
  );
  cache = null; // force reload on next read
}

// Roles that may APPROVE in a given area — ADMIN always, plus anyone whose
// matrix row (or default) grants canApprove there. Drives the "who can approve"
// displays and the Send-to picker so they stay in sync with the matrix.
export async function approverRolesForArea(area: Area): Promise<Role[]> {
  const matrix = await getRoleMatrix();
  const out: Role[] = ["ADMIN"];
  for (const role of EDITABLE_ROLES) {
    if (matrix[role]?.[area]?.canApprove) out.push(role);
  }
  return out;
}

// Human label for who may approve in an area — in the access-level vocabulary
// (e.g. "Management or Oversight"), derived live from the matrix. Replaces the
// old hardcoded "Super Admin or Director".
export async function approverLabelForArea(area: Area): Promise<string> {
  const roles = await approverRolesForArea(area);
  const labels = [...new Set(roles.map((r) => ACCESS_ROLE_LABELS[r] ?? r))];
  if (labels.length === 0) return "an approver";
  if (labels.length === 1) return labels[0];
  return `${labels.slice(0, -1).join(", ")} or ${labels[labels.length - 1]}`;
}

export async function resetRoleMatrix(): Promise<void> {
  await prisma.rolePermission.deleteMany();
  cache = null;
}
