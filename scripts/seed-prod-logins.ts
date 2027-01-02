import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";

// ─────────────────────────────────────────────────────────────────────────────
// Demo/test login set for the client to exercise every department & role, plus
// the three portal party types (distributor, dealer-under-distributor, and an
// independent dealer). Idempotent: re-running upserts the same rows and resets
// every password back to seeka123. Emails use @seeka.test so these accounts are
// easy to spot and remove later. Does NOT touch any real client data.
// ─────────────────────────────────────────────────────────────────────────────

const PASSWORD = "seeka123";

// One department per assignable role → its login. accessRole drives what the
// login can see (the sidebar/permissions flow from the role).
const TEAMS: { dept: string; role: string; email: string; name: string }[] = [
  { dept: "Management", role: "ADMIN", email: "management@seeka.test", name: "Management (Demo)" },
  { dept: "Oversight", role: "DIRECTOR", email: "oversight@seeka.test", name: "Director (Demo)" },
  { dept: "Stock & Warehouse", role: "STOCK", email: "stock@seeka.test", name: "Stock User (Demo)" },
  { dept: "Store", role: "STORE", email: "store@seeka.test", name: "Store Keeper (Demo)" },
  { dept: "Procurement", role: "BUYING", email: "procurement@seeka.test", name: "Procurement (Demo)" },
  { dept: "Sales", role: "SELLING", email: "sales@seeka.test", name: "Sales User (Demo)" },
  { dept: "Finance", role: "ACCOUNTS", email: "finance@seeka.test", name: "Finance (Demo)" },
  { dept: "Production", role: "PRODUCTION", email: "production@seeka.test", name: "Production (Demo)" },
  { dept: "R&D", role: "RND", email: "rnd@seeka.test", name: "R&D (Demo)" },
  { dept: "CRM", role: "CRM", email: "crm@seeka.test", name: "CRM User (Demo)" },
  { dept: "Audit", role: "VIEWER", email: "viewer@seeka.test", name: "Viewer (Demo)" },
];

async function main() {
  const hash = await bcrypt.hash(PASSWORD, 10);
  const out: { dept: string; role: string; email: string }[] = [];

  // 1) Internal departments + one user each.
  for (const t of TEAMS) {
    const dept = await prisma.department.upsert({
      where: { name: t.dept },
      update: { accessRole: t.role as never, disabled: false },
      create: { name: t.dept, accessRole: t.role as never },
    });
    const user = await prisma.user.upsert({
      where: { email: t.email },
      update: { role: t.role as never, departmentId: dept.id, passwordHash: hash, disabled: false, name: t.name },
      create: { email: t.email, name: t.name, role: t.role as never, departmentId: dept.id, passwordHash: hash },
    });
    // Make the demo user the team's manager so the department looks staffed.
    await prisma.department.update({ where: { id: dept.id }, data: { managerId: user.id } });
    out.push({ dept: t.dept, role: t.role, email: t.email });
  }

  // 2) Portal parties + DEALER logins: a distributor, a dealer under it, and an
  //    independent dealer (no parent). partyType/parent drive portal scoping.
  const distributor = await prisma.dealer.upsert({
    where: { code: "DIST-DEMO" },
    update: { partyType: "DISTRIBUTOR", name: "Demo Distributor", disabled: false },
    create: { code: "DIST-DEMO", partyType: "DISTRIBUTOR", name: "Demo Distributor", tier: "GOLD" },
  });
  const dealer = await prisma.dealer.upsert({
    where: { code: "DLR-DEMO" },
    update: { partyType: "DEALER", name: "Demo Dealer", parentDistributorId: distributor.id, disabled: false },
    create: { code: "DLR-DEMO", partyType: "DEALER", name: "Demo Dealer", parentDistributorId: distributor.id, tier: "SILVER" },
  });
  const independent = await prisma.dealer.upsert({
    where: { code: "DLR-IND-DEMO" },
    update: { partyType: "DEALER", name: "Demo Independent Dealer", parentDistributorId: null, disabled: false },
    create: { code: "DLR-IND-DEMO", partyType: "DEALER", name: "Demo Independent Dealer", tier: "STANDARD" },
  });

  const portal: { email: string; name: string; dealerId: string; label: string }[] = [
    { email: "distributor@seeka.test", name: "Distributor Portal (Demo)", dealerId: distributor.id, label: "DISTRIBUTOR · Demo Distributor" },
    { email: "dealer@seeka.test", name: "Dealer Portal (Demo)", dealerId: dealer.id, label: "DEALER · Demo Dealer (under Demo Distributor)" },
    { email: "independent@seeka.test", name: "Independent Dealer Portal (Demo)", dealerId: independent.id, label: "DEALER · Demo Independent Dealer (no distributor)" },
  ];
  const portalOut: { label: string; email: string }[] = [];
  for (const p of portal) {
    await prisma.user.upsert({
      where: { email: p.email },
      update: { role: "DEALER", dealerId: p.dealerId, passwordHash: hash, disabled: false, name: p.name },
      create: { email: p.email, name: p.name, role: "DEALER", dealerId: p.dealerId, passwordHash: hash },
    });
    portalOut.push({ label: p.label, email: p.email });
  }

  // 3) Print the credential list.
  console.log("\n============================================================");
  console.log("  SEEKA — DEMO LOGINS   (password for ALL: " + PASSWORD + ")");
  console.log("============================================================\n");
  console.log("INTERNAL (by department → role):");
  for (const r of out) console.log(`  ${r.dept.padEnd(18)} ${r.role.padEnd(11)} ${r.email}`);
  console.log("\nPORTAL (dealer / distributor / independent):");
  for (const r of portalOut) console.log(`  ${r.label}\n      ${r.email}`);
  console.log("\nExisting super-admin is unchanged (not touched by this script).");
  console.log("Total created/updated: " + (out.length + portalOut.length) + " logins.\n");

  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error("FAILED:", e?.message ?? e);
  await prisma.$disconnect();
  process.exit(1);
});
