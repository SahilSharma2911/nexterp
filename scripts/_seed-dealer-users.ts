import "dotenv/config";
import { prisma } from "../lib/prisma";
import bcrypt from "bcryptjs";

async function main() {
  const dealers = await prisma.dealer.findMany({
    where: { partyType: "DEALER" },
    orderBy: { createdAt: "asc" },
    take: 2,
    select: { id: true, name: true },
  });
  if (dealers.length < 2) throw new Error("Need 2 dealers — run seed:dms");
  const hash = await bcrypt.hash("dealer123", 10);
  const out: Record<string, string> = {};
  for (let i = 0; i < 2; i++) {
    const email = `dealer${i + 1}@seeka.test`;
    const u = await prisma.user.upsert({
      where: { email },
      update: { role: "DEALER", dealerId: dealers[i].id, passwordHash: hash },
      create: { email, name: `Dealer ${i + 1} (QA)`, role: "DEALER", dealerId: dealers[i].id, passwordHash: hash },
      select: { id: true },
    });
    out[email] = `${dealers[i].name} (${dealers[i].id}) user=${u.id}`;
  }
  // Also expose a vehicle id that belongs to dealer 2 (for cross-dealer test).
  const d2vehicle = await prisma.vehicle.findFirst({ where: { dealerId: dealers[1].id }, select: { id: true } });
  console.log(JSON.stringify({ dealers: out, dealer1Id: dealers[0].id, dealer2Id: dealers[1].id, dealer2VehicleId: d2vehicle?.id ?? null }, null, 2));
  await prisma.$disconnect();
}
main().catch(async (e) => { console.error(e.message); await prisma.$disconnect(); process.exit(1); });
