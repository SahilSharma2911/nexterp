import type { Prisma, WarrantyComponent } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type {
  CreateOemClaimValues,
  UpdateOemClaimValues,
  OemCommentValues,
  OemMappingValues,
  OemClaimRow,
  OemMappingRow,
  OemClaimStatus,
} from "@/modules/dms/oem-claims/schema";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const DECIDED: OemClaimStatus[] = ["APPROVED", "PARTIAL", "REIMB_PENDING", "REIMBURSED", "CLOSED"];

type Row = Prisma.OemClaimGetPayload<{
  include: {
    supplier: { select: { supplierName: true } };
    comms: { orderBy: { at: "asc" } };
  };
}>;

function toRow(r: Row): OemClaimRow {
  const approved = Number(r.approvedValue);
  const reimbursed = Number(r.reimbursedValue);
  return {
    id: r.id,
    name: r.name,
    supplierId: r.supplierId,
    supplier: r.supplier.supplierName,
    oemClaimNo: r.oemClaimNo,
    status: r.status as OemClaimStatus,
    submittedValue: Number(r.submittedValue),
    approvedValue: approved,
    rejectedValue: Number(r.rejectedValue),
    reimbursedValue: reimbursed,
    outstanding: DECIDED.includes(r.status as OemClaimStatus)
      ? Math.max(0, round2(approved - reimbursed))
      : 0,
    submittedAt: r.submittedAt ? r.submittedAt.toISOString() : null,
    comms: r.comms.map((c) => ({
      id: c.id,
      author: c.author,
      body: c.body,
      at: c.at.toISOString(),
    })),
  };
}

const INCLUDE = {
  supplier: { select: { supplierName: true } },
  comms: { orderBy: { at: "asc" } },
} as const;

export async function suggestOemForComponent(
  component: WarrantyComponent,
): Promise<string | null> {
  const m = await prisma.oemComponentMapping.findUnique({ where: { component } });
  return m?.supplierId ?? null;
}

export async function listOemClaimsForClaim(
  claimId: string,
): Promise<OemClaimRow[]> {
  const rows = await prisma.oemClaim.findMany({
    where: { claimId },
    orderBy: { createdAt: "asc" },
    include: INCLUDE,
  });
  return rows.map(toRow);
}

export async function createOemClaim(
  v: CreateOemClaimValues,
): Promise<OemClaimRow> {
  const claim = await prisma.warrantyClaim.findUnique({
    where: { id: v.claimId },
    select: { claimAmount: true },
  });
  if (!claim) throw new Error("Claim not found");
  const year = new Date().getFullYear();
  const count = await prisma.oemClaim.count();
  const name = `OCLM-${year}-${String(count + 1).padStart(5, "0")}`;
  const r = await prisma.oemClaim.create({
    data: {
      name,
      claimId: v.claimId,
      supplierId: v.supplierId,
      submittedValue: claim.claimAmount,
    },
    include: INCLUDE,
  });
  return toRow(r);
}

export async function updateOemClaim(
  id: string,
  v: UpdateOemClaimValues,
): Promise<OemClaimRow> {
  const existing = await prisma.oemClaim.findUnique({ where: { id } });
  if (!existing) throw new Error("OEM claim not found");
  const data: Prisma.OemClaimUpdateInput = {};
  if (v.oemClaimNo !== undefined) data.oemClaimNo = v.oemClaimNo?.trim() || null;
  if (v.approvedValue !== undefined) data.approvedValue = v.approvedValue;
  if (v.rejectedValue !== undefined) data.rejectedValue = v.rejectedValue;
  if (v.reimbursedValue !== undefined) data.reimbursedValue = v.reimbursedValue;
  if (v.status) {
    data.status = v.status;
    if (v.status === "SUBMITTED" && !existing.submittedAt) data.submittedAt = new Date();
    if (DECIDED.includes(v.status)) data.decisionAt = new Date();
  }
  const r = await prisma.oemClaim.update({ where: { id }, data, include: INCLUDE });
  return toRow(r);
}

export async function addOemComment(
  oemClaimId: string,
  v: OemCommentValues,
): Promise<OemClaimRow> {
  await prisma.oemCommunication.create({
    data: { oemClaimId, author: v.author?.trim() || null, body: v.body.trim() },
  });
  const r = await prisma.oemClaim.findUniqueOrThrow({
    where: { id: oemClaimId },
    include: INCLUDE,
  });
  return toRow(r);
}

// ── Component → OEM mapping master ──────────────────────────────────────────
export async function listOemMappings(): Promise<OemMappingRow[]> {
  const rows = await prisma.oemComponentMapping.findMany({
    orderBy: { component: "asc" },
    include: { supplier: { select: { supplierName: true } } },
  });
  return rows.map((m) => ({
    id: m.id,
    component: m.component,
    supplierId: m.supplierId,
    supplier: m.supplier.supplierName,
    notes: m.notes,
  }));
}

export async function upsertOemMapping(v: OemMappingValues): Promise<void> {
  const component = v.component as WarrantyComponent;
  await prisma.oemComponentMapping.upsert({
    where: { component },
    update: { supplierId: v.supplierId, notes: v.notes?.trim() || null },
    create: { component, supplierId: v.supplierId, notes: v.notes?.trim() || null },
  });
}

export async function deleteOemMapping(component: string): Promise<void> {
  await prisma.oemComponentMapping.delete({
    where: { component: component as WarrantyComponent },
  });
}
