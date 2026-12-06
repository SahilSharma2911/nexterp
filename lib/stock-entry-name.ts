import type { Prisma, PrismaClient } from "@prisma/client";

// Next free SE-<year>-##### for a new Stock Entry. Taken from the highest
// existing number of the year — never a row count, which collides once any
// entry has been deleted. Every Stock Entry creator must use this.
export async function nextStockEntryName(
  db: PrismaClient | Prisma.TransactionClient,
  at: Date = new Date(),
): Promise<string> {
  const prefix = `SE-${at.getFullYear()}-`;
  const last = await db.stockEntry.findFirst({
    where: { name: { startsWith: prefix } },
    orderBy: { name: "desc" },
    select: { name: true },
  });
  const n = last ? Number(last.name.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(n).padStart(5, "0")}`;
}
