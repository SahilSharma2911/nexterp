import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type Db = PrismaClient | Prisma.TransactionClient;

// Next free CRM document number (LEAD-2026-00001, TD-…, QT-…, BKG-…, CUS-…):
// highest existing number of the year + 1 — never a row count, which collides
// after a delete or when two records are created at the same moment.
export async function nextCrmCode(
  kind: "lead" | "customer" | "testDrive" | "quotation" | "booking" | "complaint",
  db: Db = prisma,
): Promise<string> {
  const prefix = {
    lead: "LEAD",
    customer: "CUS",
    testDrive: "TD",
    quotation: "QT",
    booking: "BKG",
    complaint: "CMP",
  }[kind];
  const start = `${prefix}-${new Date().getFullYear()}-`;
  let last: string | undefined;
  if (kind === "customer") {
    const r = await db.crmCustomer.findFirst({
      where: { code: { startsWith: start } },
      orderBy: { code: "desc" },
      select: { code: true },
    });
    last = r?.code;
  } else {
    const args = {
      where: { name: { startsWith: start } },
      orderBy: { name: "desc" as const },
      select: { name: true },
    };
    const r =
      kind === "lead"
        ? await db.lead.findFirst(args)
        : kind === "testDrive"
          ? await db.testDrive.findFirst(args)
          : kind === "quotation"
            ? await db.quotation.findFirst(args)
            : kind === "complaint"
              ? await db.crmComplaint.findFirst(args)
              : await db.booking.findFirst(args);
    last = r?.name;
  }
  const n = last ? Number(last.slice(start.length)) + 1 : 1;
  return `${start}${String(n).padStart(5, "0")}`;
}

/** Retry a create a few times if it hits a unique-number collision (P2002). */
export async function withCodeRetry<T>(fn: () => Promise<T>, attempts = 5): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002" || i >= attempts - 1) throw e;
    }
  }
}
