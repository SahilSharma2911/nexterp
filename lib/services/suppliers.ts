import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertDifferentApprover } from "@/lib/services/party-guards";
import { recordAudit } from "@/lib/services/audit-log";
import { createApprovalRequest, resolveApprovalRequest } from "@/lib/services/approvals";
import { isMasked } from "@/lib/field-mask";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import type {
  Supplier,
  SupplierDetail,
  SupplierFormValues,
} from "@/features/suppliers/schema";

const SORTABLE = ["supplierName", "code", "category", "createdAt"] as const;

type Row = Prisma.SupplierGetPayload<object>;

function toItem(r: Row): Supplier {
  return {
    id: r.id,
    code: r.code,
    supplierName: r.supplierName,
    supplierGroup: r.supplierGroup,
    category: r.category,
    approvalStatus: r.approvalStatus,
    bankVerified: r.bankVerified,
    disabled: r.disabled,
  };
}

type DetailRow = Prisma.SupplierGetPayload<{ include: { documents: true } }>;

function toDetail(r: DetailRow): SupplierDetail {
  return {
    ...toItem(r),
    gstin: r.gstin,
    pan: r.pan,
    contactPerson: r.contactPerson,
    phone: r.phone,
    email: r.email,
    addressLine1: r.addressLine1,
    addressLine2: r.addressLine2,
    city: r.city,
    state: r.state,
    country: r.country,
    postalCode: r.postalCode,
    paymentTerms: r.paymentTerms,
    creditDays: r.creditDays,
    creditLimit: r.creditLimit != null ? Number(r.creditLimit) : null,
    minOrderQty: r.minOrderQty,
    deliveryTerms: r.deliveryTerms,
    currency: r.currency,
    bankName: r.bankName,
    bankAccountNo: r.bankAccountNo,
    ifsc: r.ifsc,
    approvedBy: r.approvedBy,
    approvedAt: r.approvedAt ? r.approvedAt.toISOString() : null,
    rejectedReason: r.rejectedReason,
    documents: r.documents
      .map((d) => ({
        id: d.id,
        docType: d.docType,
        fileName: d.fileName,
        fileUrl: d.fileUrl,
        uploadedBy: d.uploadedBy,
        uploadedAt: d.uploadedAt.toISOString(),
      }))
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)),
  };
}

function toData(v: SupplierFormValues) {
  const s = (x?: string | null) => (x?.trim() ? x.trim() : null);
  return {
    supplierName: v.supplierName.trim(),
    supplierGroup: s(v.supplierGroup),
    category: s(v.category),
    gstin: s(v.gstin),
    pan: s(v.pan),
    contactPerson: s(v.contactPerson),
    phone: s(v.phone),
    email: s(v.email),
    addressLine1: s(v.addressLine1),
    addressLine2: s(v.addressLine2),
    city: s(v.city),
    state: s(v.state),
    country: s(v.country),
    postalCode: s(v.postalCode),
    paymentTerms: s(v.paymentTerms),
    creditDays: v.creditDays ?? null,
    creditLimit: v.creditLimit ?? null,
    minOrderQty: v.minOrderQty ?? null,
    deliveryTerms: s(v.deliveryTerms),
    currency: s(v.currency) ?? "INR",
    bankName: s(v.bankName),
    bankAccountNo: s(v.bankAccountNo),
    ifsc: s(v.ifsc),
    disabled: v.disabled,
  };
}

// Reject a GSTIN/PAN already used by a different supplier (PRD §6.2/§6.5).
async function assertUniqueTaxIds(
  v: SupplierFormValues,
  excludeId?: string,
) {
  const gstin = v.gstin?.trim();
  const pan = v.pan?.trim();
  if (gstin) {
    const dupe = await prisma.supplier.findFirst({
      where: { gstin, id: excludeId ? { not: excludeId } : undefined },
      select: { supplierName: true },
    });
    if (dupe)
      throw new Error(`GSTIN already used by supplier "${dupe.supplierName}"`);
  }
  if (pan) {
    const dupe = await prisma.supplier.findFirst({
      where: { pan, id: excludeId ? { not: excludeId } : undefined },
      select: { supplierName: true },
    });
    if (dupe)
      throw new Error(`PAN already used by supplier "${dupe.supplierName}"`);
  }
}

async function nextCode() {
  const last = await prisma.supplier.findFirst({
    where: { code: { startsWith: "SUP-" } },
    orderBy: { code: "desc" },
    select: { code: true },
  });
  const n = last?.code ? parseInt(last.code.slice(4), 10) || 0 : 0;
  return `SUP-${String(n + 1).padStart(5, "0")}`;
}

export async function listSuppliers(
  p: ListParams,
  filters: { approvalStatus?: string; category?: string } = {},
): Promise<ListResponse<Supplier>> {
  const and: Prisma.SupplierWhereInput[] = [];
  if (p.search)
    and.push({
      OR: [
        { supplierName: { contains: p.search, mode: "insensitive" } },
        { code: { contains: p.search, mode: "insensitive" } },
        { gstin: { contains: p.search, mode: "insensitive" } },
        { category: { contains: p.search, mode: "insensitive" } },
      ],
    });
  if (filters.approvalStatus)
    and.push({ approvalStatus: filters.approvalStatus as never });
  if (filters.category) and.push({ category: filters.category });
  const where: Prisma.SupplierWhereInput = and.length ? { AND: and } : {};
  const orderBy = parseSort(p.sort, SORTABLE, { supplierName: "asc" });

  const [rows, total] = await Promise.all([
    prisma.supplier.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
    }),
    prisma.supplier.count({ where }),
  ]);

  return { rows: rows.map(toItem), total, page: p.page, limit: p.limit };
}

export async function supplierOptions() {
  // Only approved, enabled suppliers can be transacted with.
  const rows = await prisma.supplier.findMany({
    where: { disabled: false, approvalStatus: "APPROVED" },
    orderBy: { supplierName: "asc" },
    select: { id: true, supplierName: true },
  });
  return rows;
}

export async function getSupplierById(
  id: string,
): Promise<SupplierDetail | null> {
  const r = await prisma.supplier.findUnique({
    where: { id },
    include: { documents: true },
  });
  return r ? toDetail(r) : null;
}

export async function createSupplier(
  values: SupplierFormValues,
  by?: string | null,
): Promise<SupplierDetail> {
  const name = values.supplierName.trim();
  const dupe = await prisma.supplier.findUnique({
    where: { supplierName: name },
  });
  if (dupe) throw new Error(`Supplier "${name}" already exists`);
  await assertUniqueTaxIds(values);
  const docs = (values.documents ?? [])
    .filter((d) => d.fileUrl && d.fileName)
    .map((d) => ({
      docType: d.docType.trim() || "Other",
      fileName: d.fileName.trim(),
      fileUrl: d.fileUrl.trim(),
      uploadedBy: by ?? null,
    }));
  const r = await prisma.supplier.create({
    data: {
      ...toData(values),
      code: await nextCode(),
      createdBy: by ?? null,
      ...(docs.length ? { documents: { create: docs } } : {}),
    },
    include: { documents: true },
  });
  // New suppliers wait for approval — put them in the approvers' inbox.
  await createApprovalRequest({
    docType: "Supplier", docId: r.id, docLabel: r.code ?? r.supplierName, title: r.supplierName, area: "buying",
    href: `/buying/suppliers/${r.id}`, requestedByName: by ?? null,
  });
  return toDetail(r);
}

export async function updateSupplier(
  id: string,
  values: SupplierFormValues,
): Promise<SupplierDetail> {
  const existing = await prisma.supplier.findUnique({ where: { id } });
  if (!existing) throw new Error("Supplier not found");
  const name = values.supplierName.trim();
  if (name !== existing.supplierName) {
    const dupe = await prisma.supplier.findUnique({
      where: { supplierName: name },
    });
    if (dupe) throw new Error(`Supplier "${name}" already exists`);
  }
  // A non-finance editor sees masked bank/PAN values; never write the mask back.
  if (isMasked(values.bankAccountNo)) values.bankAccountNo = existing.bankAccountNo ?? "";
  if (isMasked(values.ifsc)) values.ifsc = existing.ifsc ?? "";
  if (isMasked(values.pan)) values.pan = existing.pan ?? "";
  await assertUniqueTaxIds(values, id);
  const r = await prisma.supplier.update({
    where: { id },
    data: toData(values),
    include: { documents: true },
  });
  return toDetail(r);
}

export async function deleteSupplier(id: string): Promise<void> {
  try {
    await prisma.supplier.delete({ where: { id } });
  } catch {
    throw new Error(
      "Can't delete — this supplier has transactions. Disable it instead.",
    );
  }
}

// ---- approval workflow (Procurement creates → Manager approves) ----

export async function approveSupplier(
  id: string,
  approver?: string,
  approverRole?: string,
  // Dynamic approve rights from the Role Access matrix (computed at the route).
  perms?: { canApprove: boolean; canApproveFinance: boolean },
) {
  const s = await prisma.supplier.findUnique({ where: { id } });
  if (!s) throw new Error("Supplier not found");
  // Maker-checker: Buying approves; a supplier with bank details additionally
  // needs Finance (Accounts) to verify them. Dynamic via the matrix; falls back
  // to the legacy role gate when perms aren't supplied (seeds/scripts).
  const needsFinance = !!(s.bankAccountNo || s.ifsc);
  const ar = approverRole ?? "";
  const mayApprove = perms
    ? (needsFinance ? perms.canApproveFinance : perms.canApprove)
    : ar === "ADMIN" ||
      (needsFinance ? ar === "ACCOUNTS" : ar === "DIRECTOR" || ar === "ACCOUNTS");
  if (!mayApprove)
    throw new Error(
      needsFinance
        ? "This supplier has bank details — Finance (Accounts) or Admin must verify & approve."
        : "Only the Director, Finance or Admin can approve a supplier.",
    );
  assertDifferentApprover(s.createdBy, approver, approverRole);
  await prisma.$transaction(async (tx) => {
    await tx.supplier.update({
      where: { id },
      data: {
        approvalStatus: "APPROVED",
        approvedBy: approver ?? null,
        approvedAt: new Date(),
        rejectedReason: null,
      },
    });
    await recordAudit(tx, {
      entity: "Supplier",
      entityId: id,
      entityLabel: s.supplierName,
      action: "APPROVED",
      actor: approver,
    });
  });
  await resolveApprovalRequest({ docType: "Supplier", docId: id, status: "APPROVED", decidedByName: approver ?? null });
}

export async function rejectSupplier(id: string, reason?: string, by?: string) {
  const s = await prisma.supplier.findUnique({ where: { id } });
  if (!s) throw new Error("Supplier not found");
  await prisma.$transaction(async (tx) => {
    await tx.supplier.update({
      where: { id },
      data: {
        approvalStatus: "REJECTED",
        rejectedReason: reason?.trim() || null,
        approvedBy: null,
        approvedAt: null,
      },
    });
    await recordAudit(tx, {
      entity: "Supplier",
      entityId: id,
      entityLabel: s.supplierName,
      action: "REJECTED",
      actor: by,
      reason,
    });
  });
  await resolveApprovalRequest({ docType: "Supplier", docId: id, status: "REJECTED", decidedByName: by ?? null });
}

export async function suspendSupplier(id: string) {
  const s = await prisma.supplier.findUnique({ where: { id } });
  if (!s) throw new Error("Supplier not found");
  if (s.approvalStatus !== "APPROVED")
    throw new Error("Only an approved supplier can be suspended");
  await prisma.$transaction(async (tx) => {
    await tx.supplier.update({
      where: { id },
      data: { approvalStatus: "SUSPENDED" },
    });
    await recordAudit(tx, {
      entity: "Supplier",
      entityId: id,
      entityLabel: s.supplierName,
      action: "SUSPENDED",
    });
  });
}

export async function reactivateSupplier(id: string) {
  const s = await prisma.supplier.findUnique({ where: { id } });
  if (!s) throw new Error("Supplier not found");
  if (s.approvalStatus !== "SUSPENDED")
    throw new Error("Only a suspended supplier can be reactivated");
  await prisma.$transaction(async (tx) => {
    await tx.supplier.update({
      where: { id },
      data: { approvalStatus: "APPROVED" },
    });
    await recordAudit(tx, {
      entity: "Supplier",
      entityId: id,
      entityLabel: s.supplierName,
      action: "REACTIVATED",
    });
  });
}

export async function setSupplierBankVerified(id: string, verified: boolean) {
  const s = await prisma.supplier.findUnique({ where: { id } });
  if (!s) throw new Error("Supplier not found");
  await prisma.supplier.update({
    where: { id },
    data: { bankVerified: verified },
  });
}

// ---- documents (GST certificate, agreement, compliance, bank) ----

export async function addSupplierDocument(
  supplierId: string,
  doc: {
    docType: string;
    fileName: string;
    fileUrl: string;
    uploadedBy?: string;
  },
) {
  const s = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!s) throw new Error("Supplier not found");
  await prisma.supplierDocument.create({
    data: {
      supplierId,
      docType: doc.docType.trim() || "Other",
      fileName: doc.fileName.trim(),
      fileUrl: doc.fileUrl.trim(),
      uploadedBy: doc.uploadedBy ?? null,
    },
  });
}

export async function removeSupplierDocument(docId: string) {
  await prisma.supplierDocument.delete({ where: { id: docId } });
}
