import { prisma } from "@/lib/prisma";
import type {
  ClaimLinesData,
  SetLinesValues,
  SetDocumentsValues,
} from "@/modules/dms/warranty-claims/lines-schema";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export async function setClaimBorneBy(
  claimId: string,
  borneBy: string | null,
): Promise<void> {
  await prisma.warrantyClaim.update({
    where: { id: claimId },
    data: { borneBy: (borneBy || null) as never },
  });
}

export async function getClaimLines(claimId: string): Promise<ClaimLinesData> {
  const [claim, parts, labour, docs] = await Promise.all([
    prisma.warrantyClaim.findUnique({
      where: { id: claimId },
      select: {
        additionalCharges: true,
        claimAmount: true,
        status: true,
        borneBy: true,
      },
    }),
    prisma.claimPart.findMany({ where: { claimId }, orderBy: { partName: "asc" } }),
    prisma.claimLabour.findMany({ where: { claimId }, orderBy: { description: "asc" } }),
    prisma.claimDocument.findMany({ where: { claimId }, orderBy: { docType: "asc" } }),
  ]);
  return {
    editable: claim?.status === "DRAFT",
    borneBy: claim?.borneBy ?? null,
    additionalCharges: Number(claim?.additionalCharges ?? 0),
    claimAmount: Number(claim?.claimAmount ?? 0),
    parts: parts.map((p) => ({
      id: p.id,
      partNumber: p.partNumber,
      partName: p.partName,
      qty: p.qty,
      unitPrice: Number(p.unitPrice),
      amount: Number(p.amount),
      serialNo: p.serialNo,
      replacementRef: p.replacementRef,
    })),
    labour: labour.map((l) => ({
      id: l.id,
      labourCode: l.labourCode,
      description: l.description,
      hours: l.hours,
      rate: Number(l.rate),
      amount: Number(l.amount),
    })),
    docs: docs.map((d) => ({
      id: d.id,
      docType: d.docType,
      fileUrl: d.fileUrl,
      status: d.status,
      comments: d.comments,
    })),
  };
}

// Replace the parts + labour sets and recompute the claim total. Only on DRAFT.
export async function setClaimLines(
  claimId: string,
  v: SetLinesValues,
): Promise<void> {
  const claim = await prisma.warrantyClaim.findUnique({
    where: { id: claimId },
    select: { status: true },
  });
  if (!claim) throw new Error("Claim not found");
  if (claim.status !== "DRAFT")
    throw new Error("Only draft claims can be edited.");

  const parts = v.parts.map((p) => ({
    partNumber: p.partNumber?.trim() || null,
    partName: p.partName.trim(),
    qty: p.qty,
    unitPrice: p.unitPrice,
    amount: round2(p.qty * p.unitPrice),
    serialNo: p.serialNo?.trim() || null,
    replacementRef: p.replacementRef?.trim() || null,
  }));
  const labour = v.labour.map((l) => ({
    labourCode: l.labourCode?.trim() || null,
    description: l.description.trim(),
    hours: l.hours,
    rate: l.rate,
    amount: round2(l.hours * l.rate),
  }));
  const additional = round2(v.additionalCharges ?? 0);
  const total = round2(
    parts.reduce((s, p) => s + p.amount, 0) +
      labour.reduce((s, l) => s + l.amount, 0) +
      additional,
  );

  await prisma.$transaction([
    prisma.claimPart.deleteMany({ where: { claimId } }),
    prisma.claimLabour.deleteMany({ where: { claimId } }),
    ...(parts.length
      ? [prisma.claimPart.createMany({ data: parts.map((p) => ({ ...p, claimId })) })]
      : []),
    ...(labour.length
      ? [prisma.claimLabour.createMany({ data: labour.map((l) => ({ ...l, claimId })) })]
      : []),
    prisma.warrantyClaim.update({
      where: { id: claimId },
      data: { additionalCharges: additional, claimAmount: total },
    }),
  ]);
}

// Replace the document checklist.
export async function setClaimDocuments(
  claimId: string,
  v: SetDocumentsValues,
): Promise<void> {
  const claim = await prisma.warrantyClaim.findUnique({
    where: { id: claimId },
    select: { id: true },
  });
  if (!claim) throw new Error("Claim not found");
  await prisma.$transaction([
    prisma.claimDocument.deleteMany({ where: { claimId } }),
    ...(v.docs.length
      ? [
          prisma.claimDocument.createMany({
            data: v.docs.map((d) => ({
              claimId,
              docType: d.docType.trim(),
              fileUrl: d.fileUrl?.trim() || null,
              status: d.status,
              comments: d.comments?.trim() || null,
            })),
          }),
        ]
      : []),
  ]);
}
