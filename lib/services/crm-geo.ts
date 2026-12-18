import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { requireCentral } from "@/lib/crm-scope";
import type { CrmScope } from "@/lib/crm-access";

// Network configuration (regions, territories, PIN → dealer). Central team
// only for changes; the central team and regional managers can read it.
export function requireNetworkRead(s: CrmScope) {
  if (s.level !== "central" && s.level !== "region")
    throw new HttpError(403, "Network coverage is managed by the Sika central team.");
}

// ── Regions ─────────────────────────────────────────────────────────────────
export async function listRegions() {
  const rows = await prisma.region.findMany({
    orderBy: { code: "asc" },
    include: { _count: { select: { territories: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    manager: r.manager,
    active: r.active,
    territoryCount: r._count.territories,
  }));
}

export async function createRegion(s: CrmScope, v: {
  code: string;
  name: string;
  manager?: string | null;
}) {
  requireCentral(s);
  const code = v.code.trim().toUpperCase();
  if (!code || !v.name.trim()) throw new Error("Code and name are required");
  const dupe = await prisma.region.findUnique({ where: { code } });
  if (dupe) throw new Error(`Region "${code}" already exists`);
  return prisma.region.create({
    data: { code, name: v.name.trim(), manager: v.manager?.trim() || null },
  });
}

export async function deleteRegion(s: CrmScope, id: string) {
  requireCentral(s);
  const [territories, dealers, users] = await Promise.all([
    prisma.territory.count({ where: { regionId: id } }),
    prisma.dealer.count({ where: { regionId: id } }),
    prisma.user.count({ where: { regionId: id } }),
  ]);
  if (territories || dealers || users)
    throw new HttpError(409, "This region still has territories, dealers or managers — move them first.");
  await prisma.region.delete({ where: { id } });
  await recordAudit(prisma, { entity: "Region", entityId: id, action: "DELETED", actor: s.userName });
}

// ── Territories ─────────────────────────────────────────────────────────────
export async function listTerritories() {
  const rows = await prisma.territory.findMany({
    orderBy: { code: "asc" },
    include: { region: { select: { name: true } } },
  });
  return rows.map((t) => ({
    id: t.id,
    code: t.code,
    name: t.name,
    regionId: t.regionId,
    region: t.region?.name ?? null,
    active: t.active,
  }));
}

export async function createTerritory(s: CrmScope, v: {
  code: string;
  name: string;
  regionId?: string | null;
}) {
  requireCentral(s);
  const code = v.code.trim().toUpperCase();
  if (!code || !v.name.trim()) throw new Error("Code and name are required");
  const dupe = await prisma.territory.findUnique({ where: { code } });
  if (dupe) throw new Error(`Territory "${code}" already exists`);
  return prisma.territory.create({
    data: { code, name: v.name.trim(), regionId: v.regionId || null },
  });
}

export async function deleteTerritory(s: CrmScope, id: string) {
  requireCentral(s);
  if (await prisma.dealerPinCode.count({ where: { territoryId: id } }))
    throw new HttpError(409, "PIN codes still point at this territory — remap them first.");
  await prisma.territory.delete({ where: { id } });
  await recordAudit(prisma, { entity: "Territory", entityId: id, action: "DELETED", actor: s.userName });
}

// ── PIN-code → dealer mapping ───────────────────────────────────────────────
export async function listPinCodes() {
  const rows = await prisma.dealerPinCode.findMany({
    orderBy: [{ pinCode: "asc" }, { isPrimary: "desc" }],
    include: {
      dealer: { select: { name: true } },
      territory: { select: { name: true } },
    },
  });
  return rows.map((p) => ({
    id: p.id,
    pinCode: p.pinCode,
    dealerId: p.dealerId,
    dealer: p.dealer.name,
    territory: p.territory?.name ?? null,
    isPrimary: p.isPrimary,
    active: p.active,
  }));
}

export async function addPinCode(s: CrmScope, v: {
  pinCode: string;
  dealerId: string;
  territoryId?: string | null;
  isPrimary?: boolean;
}) {
  requireCentral(s);
  const pinCode = v.pinCode.trim();
  if (!/^\d{6}$/.test(pinCode)) throw new Error("Enter a valid 6-digit PIN code");
  if (!v.dealerId) throw new Error("Pick a dealer");
  const dupe = await prisma.dealerPinCode.findUnique({
    where: { pinCode_dealerId: { pinCode, dealerId: v.dealerId } },
  });
  if (dupe) throw new Error("This dealer already covers that PIN code");
  // Only one primary dealer per PIN.
  if (v.isPrimary)
    await prisma.dealerPinCode.updateMany({
      where: { pinCode, isPrimary: true },
      data: { isPrimary: false },
    });
  const row = await prisma.dealerPinCode.create({
    data: {
      pinCode,
      dealerId: v.dealerId,
      territoryId: v.territoryId || null,
      isPrimary: v.isPrimary ?? false,
    },
  });
  await recordAudit(prisma, { entity: "PinCode", entityId: pinCode, entityLabel: pinCode, action: "DEALER_ADDED", actor: s.userName, detail: { dealerId: v.dealerId, primary: !!v.isPrimary } });
  return row;
}

/** Make this mapping the PIN's primary dealer. */
export async function setPrimaryPin(s: CrmScope, id: string) {
  requireCentral(s);
  const row = await prisma.dealerPinCode.findUnique({ where: { id } });
  if (!row) throw new HttpError(404, "Mapping not found");
  await prisma.$transaction([
    prisma.dealerPinCode.updateMany({ where: { pinCode: row.pinCode, isPrimary: true }, data: { isPrimary: false } }),
    prisma.dealerPinCode.update({ where: { id }, data: { isPrimary: true } }),
  ]);
  await recordAudit(prisma, { entity: "PinCode", entityId: row.pinCode, entityLabel: row.pinCode, action: "PRIMARY_CHANGED", actor: s.userName, detail: { dealerId: row.dealerId } });
}

/** Bulk import "PIN,dealerCode,primary" lines. Returns per-line results. */
export async function importPinCodes(s: CrmScope, csv: string) {
  requireCentral(s);
  const dealers = new Map(
    (await prisma.dealer.findMany({ select: { id: true, code: true } })).map((d) => [d.code.trim().toUpperCase(), d.id]),
  );
  let added = 0;
  const errors: string[] = [];
  const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const [i, line] of lines.entries()) {
    const [pin, code, primary] = line.split(",").map((x) => x.trim());
    if (i === 0 && !/^\d/.test(pin)) continue; // header row
    const dealerId = dealers.get((code ?? "").toUpperCase());
    if (!dealerId) { errors.push(`Line ${i + 1}: unknown dealer code "${code}"`); continue; }
    try {
      await addPinCode(s, { pinCode: pin, dealerId, isPrimary: /^(y|yes|1|true|primary)$/i.test(primary ?? "") });
      added++;
    } catch (e) {
      errors.push(`Line ${i + 1}: ${(e as Error).message}`);
    }
  }
  return { added, errors };
}

export async function removePinCode(s: CrmScope, id: string) {
  requireCentral(s);
  const row = await prisma.dealerPinCode.findUnique({ where: { id } });
  if (!row) return;
  await prisma.dealerPinCode.delete({ where: { id } });
  await recordAudit(prisma, { entity: "PinCode", entityId: row.pinCode, entityLabel: row.pinCode, action: "DEALER_REMOVED", actor: s.userName, detail: { dealerId: row.dealerId } });
}

// Eligible dealers for a PIN (primary first) — used by Phase-2 lead routing.
export async function dealersForPin(pinCode: string) {
  const rows = await prisma.dealerPinCode.findMany({
    where: { pinCode: pinCode.trim(), active: true, dealer: { disabled: false } },
    orderBy: { isPrimary: "desc" },
    include: { dealer: { select: { id: true, name: true } } },
  });
  return rows.map((r) => ({
    dealerId: r.dealerId,
    dealer: r.dealer.name,
    isPrimary: r.isPrimary,
  }));
}
