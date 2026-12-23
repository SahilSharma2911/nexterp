import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import {
  createItemRequest,
  approveItemRequest,
  fulfilItemRequest,
} from "@/lib/services/item-requests";

// Seed two production departments (teams), each: a WIP store, a PRODUCTION-role
// manager + member pinned to it, and a little granted stock so the Production
// Stores view has data.
const TEAMS = [
  {
    store: "Production · Assembly Line",
    dept: "Assembly Line",
    manager: { email: "assembly.manager@nexterp.app", name: "Assembly Manager" },
    member: { email: "assembly.worker@nexterp.app", name: "Assembly Worker" },
  },
  {
    store: "Production · Battery Line",
    dept: "Battery Line",
    manager: { email: "battery.manager@nexterp.app", name: "Battery Manager" },
    member: { email: "battery.worker@nexterp.app", name: "Battery Worker" },
  },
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

async function ensureUser(email: string, name: string, departmentId: string, hash: string) {
  const u = await prisma.user.upsert({
    where: { email },
    update: { role: "PRODUCTION", departmentId, disabled: false, name },
    create: { email, name, role: "PRODUCTION", departmentId, passwordHash: hash },
  });
  return u.id;
}

async function grantStock(storeId: string, take: number) {
  const bins = await prisma.bin.findMany({
    where: {
      actualQty: { gt: 2 },
      warehouse: { warehouseType: { notIn: ["Work In Progress", "WIP"] } },
    },
    include: { warehouse: true },
    orderBy: { actualQty: "desc" },
    take: 20,
  });
  for (const b of bins.slice(0, take)) {
    const here = await prisma.bin.findUnique({
      where: { itemId_warehouseId: { itemId: b.itemId, warehouseId: storeId } },
    });
    if (here && here.actualQty > 0) continue;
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
    const dept = await prisma.department.upsert({
      where: { name: t.dept },
      update: { accessRole: "PRODUCTION", warehouseId: storeId, disabled: false },
      create: { name: t.dept, accessRole: "PRODUCTION", warehouseId: storeId },
    });
    const managerId = await ensureUser(t.manager.email, t.manager.name, dept.id, hash);
    await ensureUser(t.member.email, t.member.name, dept.id, hash);
    await prisma.department.update({ where: { id: dept.id }, data: { managerId } });
    await grantStock(storeId, 2);
    const members = await prisma.user.count({ where: { departmentId: dept.id } });
    const held = await prisma.bin.count({ where: { warehouseId: storeId, actualQty: { gt: 0 } } });
    console.log(`✓ ${t.dept}: ${members} member(s), ${held} item(s) in store`);
    console.log(`    manager ${t.manager.email} / ${PASSWORD}`);
    console.log(`    member  ${t.member.email} / ${PASSWORD}`);
  }
}

main().then(() => prisma.$disconnect()).catch((e) => { console.error(e); process.exit(1); });
