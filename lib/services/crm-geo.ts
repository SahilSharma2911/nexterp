import { prisma } from "@/lib/prisma";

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

export async function createRegion(v: {
  code: string;
  name: string;
  manager?: string | null;
}) {
  const code = v.code.trim().toUpperCase();
  if (!code || !v.name.trim()) throw new Error("Code and name are required");
  const dupe = await prisma.region.findUnique({ where: { code } });
  if (dupe) throw new Error(`Region "${code}" already exists`);
  return prisma.region.create({
    data: { code, name: v.name.trim(), manager: v.manager?.trim() || null },
  });
}

export async function deleteRegion(id: string) {
  await prisma.region.delete({ where: { id } });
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

export async function createTerritory(v: {
  code: string;
  name: string;
  regionId?: string | null;
}) {
  const code = v.code.trim().toUpperCase();
  if (!code || !v.name.trim()) throw new Error("Code and name are required");
  const dupe = await prisma.territory.findUnique({ where: { code } });
  if (dupe) throw new Error(`Territory "${code}" already exists`);
  return prisma.territory.create({
    data: { code, name: v.name.trim(), regionId: v.regionId || null },
  });
}

export async function deleteTerritory(id: string) {
  await prisma.territory.delete({ where: { id } });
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

export async function addPinCode(v: {
  pinCode: string;
  dealerId: string;
  territoryId?: string | null;
  isPrimary?: boolean;
}) {
  const pinCode = v.pinCode.trim();
  if (!/^\d{4,6}$/.test(pinCode)) throw new Error("Enter a valid PIN code");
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
  return prisma.dealerPinCode.create({
    data: {
      pinCode,
      dealerId: v.dealerId,
      territoryId: v.territoryId || null,
      isPrimary: v.isPrimary ?? false,
    },
  });
}

export async function removePinCode(id: string) {
  await prisma.dealerPinCode.delete({ where: { id } });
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
