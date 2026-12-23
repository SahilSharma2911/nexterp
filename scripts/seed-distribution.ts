import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { ensureDealerWarehouse } from "@/lib/services/dealers";
import { buildScope } from "@/lib/crm-access";

async function upDealer(code: string, name: string, partyType: "DEALER" | "DISTRIBUTOR", parentId: string | null) {
  const d = await prisma.dealer.upsert({
    where: { code },
    update: { name, partyType, parentDistributorId: parentId, disabled: false, lifecycleStatus: "ACTIVE" },
    create: { code, name, partyType, parentDistributorId: parentId, disabled: false, lifecycleStatus: "ACTIVE" },
  });
  await ensureDealerWarehouse(d.id, d.name, d.code);
  return d;
}

async function main() {
  const dist = await upDealer("DIST-01", "North Distribution", "DISTRIBUTOR", null);
  await upDealer("DLR-N1", "Metro EV (North)", "DEALER", dist.id);
  await upDealer("DLR-N2", "City EV (North)", "DEALER", dist.id);
  await upDealer("DLR-IND", "Lakeside EV (Independent)", "DEALER", null);

  const hash = await hashPassword("seeka123");
  await prisma.user.upsert({
    where: { email: "distributor@nexterp.app" },
    update: { role: "DEALER", crmRole: "DEALER_OWNER", dealerId: dist.id, disabled: false, name: "North Distributor" },
    create: { email: "distributor@nexterp.app", name: "North Distributor", role: "DEALER", crmRole: "DEALER_OWNER", dealerId: dist.id, passwordHash: hash },
  });

  // Verify scope: distributor sees itself + its children.
  const kids = await prisma.dealer.findMany({ where: { parentDistributorId: dist.id }, select: { id: true, name: true } });
  const scope = buildScope(
    { id: "x", name: "North Distributor", role: "DEALER", crmRole: "DEALER_OWNER", dealerId: dist.id, regionId: null },
    [],
    kids.map((k) => k.id),
  );
  console.log("Distributor:", dist.name, "(DIST-01)");
  console.log("  children:", kids.map((k) => k.name).join(", "));
  console.log("  scope.dealerIds count:", scope.dealerIds?.length, "(self + children =", 1 + kids.length, ")");
  console.log("  login distributor@nexterp.app / seeka123");
}
main().then(() => prisma.$disconnect()).catch((e) => { console.error(e); process.exit(1); });
