import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { requireCentral } from "@/lib/crm-scope";
import type { CrmScope } from "@/lib/crm-access";

// Duplicate customer review (PRD §8.2–8.3). Mobile numbers are unique, so the
// same person can still slip in twice under different mobiles — caught here by
// shared email, an alternate mobile that is another customer's number, or the
// same name at the same PIN. The central team merges (keeping every lead,
// activity, test drive, quotation and booking) or marks a pair as different.

export type DupCustomer = {
  id: string; code: string; name: string; mobile: string; altMobile: string | null;
  email: string | null; city: string | null; pinCode: string | null; source: string | null;
  leads: number; createdAt: string;
};
export type DupPair = { a: DupCustomer; b: DupCustomer; reasons: string[] };

const pairKey = (x: string, y: string) => (x < y ? `${x}|${y}` : `${y}|${x}`);
const normName = (n: string) => n.toLowerCase().replace(/[^a-z]/g, "");

export async function findDuplicates(s: CrmScope): Promise<DupPair[]> {
  requireCentral(s);
  const [rows, dismissed] = await Promise.all([
    prisma.crmCustomer.findMany({
      select: {
        id: true, code: true, name: true, mobile: true, altMobile: true, email: true, city: true,
        pinCode: true, source: true, createdAt: true, _count: { select: { leads: true } },
      },
      orderBy: { createdAt: "asc" },
      take: 20000,
    }),
    prisma.crmDuplicateDismissal.findMany({ select: { customerAId: true, customerBId: true } }),
  ]);
  const skip = new Set(dismissed.map((d) => pairKey(d.customerAId, d.customerBId)));
  const reasons = new Map<string, Set<string>>();
  const add = (x: string, y: string, why: string) => {
    if (x === y) return;
    const k = pairKey(x, y);
    if (skip.has(k)) return;
    if (!reasons.has(k)) reasons.set(k, new Set());
    reasons.get(k)!.add(why);
  };
  // Bucket by each signal, then pair everyone inside a bucket.
  const bucket = (keyOf: (c: (typeof rows)[number]) => string | null, why: string) => {
    const m = new Map<string, string[]>();
    for (const c of rows) {
      const k = keyOf(c);
      if (!k) continue;
      m.set(k, [...(m.get(k) ?? []), c.id]);
    }
    for (const ids of m.values()) {
      if (ids.length < 2 || ids.length > 20) continue; // a huge bucket is noise (e.g. a shared office email)
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) add(ids[i], ids[j], why);
    }
  };
  bucket((c) => c.email?.trim().toLowerCase() || null, "Same email");
  bucket((c) => (c.pinCode && normName(c.name).length >= 3 ? `${normName(c.name)}@${c.pinCode}` : null), "Same name & PIN");
  const byMobile = new Map(rows.map((c) => [c.mobile, c.id]));
  for (const c of rows) {
    if (!c.altMobile) continue;
    const other = byMobile.get(c.altMobile);
    if (other) add(c.id, other, "Alternate mobile is the other customer's number");
  }
  bucket((c) => c.altMobile, "Same alternate mobile");

  const byId = new Map(rows.map((c) => [c.id, c]));
  const view = (c: (typeof rows)[number]): DupCustomer => ({
    id: c.id, code: c.code, name: c.name, mobile: c.mobile, altMobile: c.altMobile, email: c.email,
    city: c.city, pinCode: c.pinCode, source: c.source, leads: c._count.leads, createdAt: c.createdAt.toISOString(),
  });
  return [...reasons.entries()]
    .map(([k, why]) => {
      const [x, y] = k.split("|");
      const a = byId.get(x)!;
      const b = byId.get(y)!;
      // Older record first — it is the natural one to keep.
      const [first, second] = a.createdAt <= b.createdAt ? [a, b] : [b, a];
      return { a: view(first), b: view(second), reasons: [...why] };
    })
    .sort((p, q) => q.reasons.length - p.reasons.length)
    .slice(0, 200);
}

/** Merge `mergeId` into `keepId`: every related record moves, then the duplicate goes. */
export async function mergeCustomers(s: CrmScope, keepId: string, mergeId: string) {
  requireCentral(s);
  if (keepId === mergeId) throw new HttpError(422, "Pick two different customers.");
  const [keep, dup] = await Promise.all([
    prisma.crmCustomer.findUnique({ where: { id: keepId } }),
    prisma.crmCustomer.findUnique({ where: { id: mergeId } }),
  ]);
  if (!keep || !dup) throw new HttpError(404, "Customer not found");
  // The earliest record holds the true original acquisition source.
  const originalSource = keep.createdAt <= dup.createdAt ? keep.source : dup.source;

  await prisma.$transaction(async (tx) => {
    const move = { where: { customerId: mergeId }, data: { customerId: keepId } };
    await tx.lead.updateMany(move);
    await tx.crmActivity.updateMany(move);
    await tx.followUp.updateMany(move);
    await tx.testDrive.updateMany(move);
    await tx.quotation.updateMany(move);
    await tx.booking.updateMany(move);
    await tx.communicationLog.updateMany(move);
    await tx.crmDuplicateDismissal.deleteMany({ where: { OR: [{ customerAId: mergeId }, { customerBId: mergeId }] } });
    await tx.crmCustomer.delete({ where: { id: mergeId } });
    // Keep's own data wins; the duplicate only fills gaps. Its mobile is kept
    // as the alternate number so future inquiries from it still match.
    await tx.crmCustomer.update({
      where: { id: keepId },
      data: {
        altMobile: keep.altMobile ?? (dup.mobile !== keep.mobile ? dup.mobile : dup.altMobile),
        email: keep.email ?? dup.email,
        city: keep.city ?? dup.city,
        state: keep.state ?? dup.state,
        pinCode: keep.pinCode ?? dup.pinCode,
        address: keep.address ?? dup.address,
        consent: keep.consent || dup.consent,
        source: originalSource,
      },
    });
  });
  await recordAudit(prisma, {
    entity: "CrmCustomer", entityId: keepId, entityLabel: keep.code, action: "MERGED", actor: s.userName,
    detail: { merged: { id: dup.id, code: dup.code, name: dup.name, mobile: dup.mobile, email: dup.email } },
  });
  return { keptId: keepId };
}

export async function dismissDuplicate(s: CrmScope, aId: string, bId: string) {
  requireCentral(s);
  const [x, y] = aId < bId ? [aId, bId] : [bId, aId];
  await prisma.crmDuplicateDismissal.upsert({
    where: { customerAId_customerBId: { customerAId: x, customerBId: y } },
    update: {},
    create: { customerAId: x, customerBId: y, by: s.userName },
  });
}
