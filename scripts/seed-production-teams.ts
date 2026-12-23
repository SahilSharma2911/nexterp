import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import {
  createItemRequest,
  approveItemRequest,
  fulfilItemRequest,
} from "@/lib/services/item-requests";

// Seed two production teams (WIP stores) + a PRODUCTION-role user pinned to each,
// and grant a little stock into each store so the Production Stores view has data.
const TEAMS = [
  { store: "Production · Assembly Line", email: "assembly@nexterp.app", name: "Assembly Team" },
  { store: "Production · Battery Line", email: "battery@nexterp.app", name: "Battery Team" },
];
const PASSWORD = "seeka123";

async function ensureStore(name: string) {
  const existing = await prisma.warehouse.findUnique({ where: { warehouseName: name } });
  if (existing) {
    await prisma.warehouse.update({
      where: { id: existing.id },
      data: { warehouseType: "Work In Progress", warehouseKind: "Factory", disabled: false },
    });
    return existing.id;
  }
  const w = await prisma.warehouse.create({
    data: { warehouseName: name, warehouseType: "Work In Progress", warehouseKind: "Factory" },
  });
  return w.id;
}

async function grantStock(storeId: string, take: number) {
  // Pick a few items that have free stock in a non-production warehouse and
  // grant them in through the real request → approve → fulfil flow.
  const bins = await prisma.bin.findMany({
    where: {
      actualQty: { gt: 2 },
      warehouse: { warehouseType: { notIn: ["Work In Progress", "WIP"] } },
    },
    include: { warehouse: true },
    orderBy: { actualQty: "desc" },
    take: 20,
  });
  // De-dupe by source warehouse so one request = one source.
  const chosen = bins.slice(0, take);
  for (const b of chosen) {
    const alreadyHere = await prisma.bin.findUnique({
      where: { itemId_warehouseId: { itemId: b.itemId, warehouseId: storeId } },
    });
    if (alreadyHere && alreadyHere.actualQty > 0) continue;
    const req = await createItemRequest(
      {
        channel: "MANUFACTURING",
        priority: "NORMAL",
        requiredBy: null,
        sourceWarehouseId: b.warehouseId,
        targetWarehouseId: storeId,
        usage: null,
        purpose: "For production",
        remarks: "seed grant",
        lines: [{ itemId: b.itemId, qty: 2 }],
      } as Parameters<typeof createItemRequest>[0],
      null,
    );
    await approveItemRequest(req.id, {});
    await fulfilItemRequest(req.id);
  }
}

async function main() {
  const hash = await hashPassword(PASSWORD);
  for (const t of TEAMS) {
    const storeId = await ensureStore(t.store);
    await prisma.user.upsert({
      where: { email: t.email },
      update: { role: "PRODUCTION", warehouseId: storeId, disabled: false, name: t.name },
      create: {
        email: t.email,
        name: t.name,
        role: "PRODUCTION",
        warehouseId: storeId,
        passwordHash: hash,
      },
    });
    await grantStock(storeId, 2);
    const held = await prisma.bin.count({ where: { warehouseId: storeId, actualQty: { gt: 0 } } });
    console.log(`✓ ${t.store} — user ${t.email} / ${PASSWORD}, ${held} item(s) in store`);
  }
}

main().then(() => prisma.$disconnect()).catch((e) => { console.error(e); process.exit(1); });
