import { prisma } from "@/lib/prisma";
import { buildScope, type CrmScope } from "@/lib/crm-access";
import { managedDealerIds } from "@/lib/crm-scope";

// Shared CRM test fixtures: an active dealer network mapped to PIN codes, users
// at every CRM level, and a price master.

/** Seeka's sellable vehicles (Stock → Products) — the only models staff can pick in the CRM. */
export async function seedVehicleModels(names = ["City", "Cargo", "Pro"]) {
  for (const n of names)
    await prisma.item.upsert({
      where: { itemCode: `VEH-${n.toUpperCase()}` },
      update: {},
      create: { itemCode: `VEH-${n.toUpperCase()}`, itemName: n, operationalType: "FINISHED_GOOD", canSell: true, lifecycleStatus: "ACTIVE" },
    });
}

export async function makeDealer(
  code: string,
  extra: { leadCapacity?: number | null; authorizedModels?: string | null; routingPriority?: number; regionId?: string | null; active?: boolean } = {},
) {
  const active = extra.active ?? true;
  await seedVehicleModels();
  return prisma.dealer.create({
    data: {
      code,
      name: `Dealer ${code}`,
      lifecycleStatus: active ? "ACTIVE" : "INACTIVE",
      disabled: !active,
      leadCapacity: extra.leadCapacity ?? null,
      authorizedModels: extra.authorizedModels ?? null,
      routingPriority: extra.routingPriority ?? 0,
      regionId: extra.regionId ?? null,
    },
  });
}

export function mapPin(pinCode: string, dealerId: string, isPrimary = false) {
  return prisma.dealerPinCode.create({ data: { pinCode, dealerId, isPrimary } });
}

let n = 0;
export async function makeUser(
  role: "ADMIN" | "CRM" | "SELLING" | "DEALER" | "STOCK" | "VIEWER",
  extra: { dealerId?: string | null; crmRole?: string | null; regionId?: string | null; name?: string } = {},
) {
  n++;
  return prisma.user.create({
    data: {
      email: `u${n}-${Date.now()}@test.local`,
      name: extra.name ?? `User ${n}`,
      passwordHash: "x",
      role,
      dealerId: extra.dealerId ?? null,
      crmRole: extra.crmRole ?? null,
      regionId: extra.regionId ?? null,
    },
  });
}

/** Same scope the API would resolve for this user. */
export async function scopeFor(userId: string): Promise<CrmScope> {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return buildScope(u, await managedDealerIds(u));
}

export function setPrice(model: string, exShowroom: number, maxDiscount: number, variant = "") {
  return prisma.crmVehiclePrice.create({ data: { model, variant, exShowroom, maxDiscount } });
}

/** A small network: central admin, two dealers on PIN 411001 (A primary), their staff. */
export async function network() {
  const dealerA = await makeDealer("DLR-A");
  const dealerB = await makeDealer("DLR-B");
  await mapPin("411001", dealerA.id, true);
  await mapPin("411001", dealerB.id, false);
  const central = await makeUser("CRM", { name: "Central" });
  const ownerA = await makeUser("DEALER", { dealerId: dealerA.id, crmRole: "DEALER_OWNER", name: "Owner A" });
  const execA = await makeUser("DEALER", { dealerId: dealerA.id, crmRole: "SALES_EXECUTIVE", name: "Exec A" });
  const ownerB = await makeUser("DEALER", { dealerId: dealerB.id, crmRole: "DEALER_OWNER", name: "Owner B" });
  return {
    dealerA, dealerB, central, ownerA, execA, ownerB,
    s: {
      central: await scopeFor(central.id),
      ownerA: await scopeFor(ownerA.id),
      execA: await scopeFor(execA.id),
      ownerB: await scopeFor(ownerB.id),
    },
  };
}

export const lead = (over: Record<string, unknown> = {}) => ({
  name: "Ravi Kumar",
  mobile: "9876543210",
  // A unique address per mobile, so the customer is bookable without tripping duplicate-email checks.
  email: `c${String(over.mobile ?? "9876543210").replace(/\D/g, "")}@example.test`,
  source: "Website",
  pinCode: "411001",
  interestedModel: "City",
  ...over,
});
