import { prisma } from "@/lib/prisma";

// Standard org departments so the user form's Department picker is populated and
// access flows from the team. Production teams are seeded separately
// (seed-production-teams.ts) with their own stores.
const DEPARTMENTS: { name: string; accessRole: string }[] = [
  { name: "Management", accessRole: "ADMIN" },
  { name: "Oversight", accessRole: "DIRECTOR" },
  { name: "Store", accessRole: "STORE" },
  { name: "R&D", accessRole: "RND" },
  { name: "Sales", accessRole: "SELLING" },
  { name: "Finance", accessRole: "ACCOUNTS" },
  { name: "CRM", accessRole: "CRM" },
];

async function main() {
  for (const d of DEPARTMENTS) {
    await prisma.department.upsert({
      where: { name: d.name },
      update: { accessRole: d.accessRole as never, disabled: false },
      create: { name: d.name, accessRole: d.accessRole as never },
    });
  }

  // Put the super-admin into Management as its manager, so "admins live in a
  // department" holds and the person's department is set.
  const mgmt = await prisma.department.findUnique({ where: { name: "Management" } });
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN" }, orderBy: { createdAt: "asc" } });
  if (mgmt && admin) {
    await prisma.user.update({ where: { id: admin.id }, data: { departmentId: mgmt.id } });
    await prisma.department.update({ where: { id: mgmt.id }, data: { managerId: admin.id } });
    console.log(`✓ ${admin.email} → Management (manager)`);
  }

  const all = await prisma.department.findMany({ orderBy: { name: "asc" }, select: { name: true, accessRole: true } });
  console.log("Departments:", all.map((d) => `${d.name}(${d.accessRole})`).join(", "));
}

main().then(() => prisma.$disconnect()).catch((e) => { console.error(e); process.exit(1); });
