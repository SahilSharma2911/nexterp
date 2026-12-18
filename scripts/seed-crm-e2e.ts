// Seeds a CRM test network for system / UI testing. Refuses to run unless
// DATABASE_URL points at a nexterp_test database.
//   DATABASE_URL=…/nexterp_test npx tsx scripts/seed-crm-e2e.ts
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";

const PASSWORD = "Test@1234";

async function main() {
  if (!/nexterp_test/.test(process.env.DATABASE_URL ?? "")) throw new Error("Refusing: DATABASE_URL must be a nexterp_test db");
  const hash = await bcrypt.hash(PASSWORD, 10);
  const region = await prisma.region.upsert({ where: { code: "WEST" }, update: {}, create: { code: "WEST", name: "West" } });
  const mkDealer = (code: string, name: string, regionId: string | null) =>
    prisma.dealer.upsert({
      where: { code },
      update: {},
      create: { code, name, lifecycleStatus: "ACTIVE", disabled: false, regionId, city: "Pune" },
    });
  const a = await mkDealer("DLR-PUNE-A", "Pune Motors A", region.id);
  const b = await mkDealer("DLR-PUNE-B", "Pune Motors B", null);
  for (const [d, primary] of [[a, true], [b, false]] as const)
    await prisma.dealerPinCode.upsert({
      where: { pinCode_dealerId: { pinCode: "411001", dealerId: d.id } },
      update: {},
      create: { pinCode: "411001", dealerId: d.id, isPrimary: primary },
    });
  const users: [string, string, "ADMIN" | "SELLING" | "DEALER" | "STOCK", string | null, string | null, string | null][] = [
    ["admin@test.local", "Admin", "ADMIN", null, null, null],
    ["central@test.local", "Central Ops", "SELLING", null, null, null],
    ["rm@test.local", "West RM", "SELLING", null, "REGIONAL_MANAGER", region.id],
    ["ownera@test.local", "Owner A", "DEALER", a.id, "DEALER_OWNER", null],
    ["execa@test.local", "Exec A", "DEALER", a.id, "SALES_EXECUTIVE", null],
    ["ownerb@test.local", "Owner B", "DEALER", b.id, "DEALER_OWNER", null],
    ["stock@test.local", "Stock Clerk", "STOCK", null, null, null],
  ];
  for (const [email, name, role, dealerId, crmRole, regionId] of users)
    await prisma.user.upsert({
      where: { email },
      update: { passwordHash: hash, role, dealerId, crmRole, regionId, disabled: false },
      create: { email, name, passwordHash: hash, role, dealerId, crmRole, regionId },
    });
  await prisma.crmVehiclePrice.upsert({
    where: { model_variant: { model: "City", variant: "" } },
    update: {},
    create: { model: "City", variant: "", exShowroom: 120000, maxDiscount: 5000 },
  });
  console.log(`Seeded. Password for every user: ${PASSWORD}`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
