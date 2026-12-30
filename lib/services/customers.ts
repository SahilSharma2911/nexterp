import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertDifferentApprover } from "@/lib/services/party-guards";
import { recordAudit } from "@/lib/services/audit-log";
import { createApprovalRequest, resolveApprovalRequest } from "@/lib/services/approvals";
import { isMasked } from "@/lib/field-mask";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import type {
  Customer,
  CustomerDetail,
  CustomerFormValues,
} from "@/features/customers/schema";

const SORTABLE = ["customerName", "code", "classification", "createdAt"] as const;

type Row = Prisma.CustomerGetPayload<object>;

function toItem(r: Row): Customer {
  return {
    id: r.id,
    code: r.code,
    customerName: r.customerName,
    customerGroup: r.customerGroup,
    classification: r.classification,
    territory: r.territory,
    approvalStatus: r.approvalStatus,
    disabled: r.disabled,
  };
}

type DetailRow = Prisma.CustomerGetPayload<{
  include: { documents: true; dealer: { select: { name: true } } };
}>;

function toDetail(r: DetailRow): CustomerDetail {
  return {
    ...toItem(r),
    gstin: r.gstin,
    pan: r.pan,
    currency: r.currency,
    contactPerson: r.contactPerson,
    phone: r.phone,
    email: r.email,
    addressLine1: r.addressLine1,
    addressLine2: r.addressLine2,
    city: r.city,
    state: r.state,
    country: r.country,
    postalCode: r.postalCode,
    priceList: r.priceList,
    discountPct: r.discountPct,
    paymentTerms: r.paymentTerms,
    creditDays: r.creditDays,
    creditLimit: r.creditLimit != null ? Number(r.creditLimit) : null,
    dealerId: r.dealerId,
    dealerName: r.dealer?.name ?? null,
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

async function assertUniqueTaxIds(v: CustomerFormValues, excludeId?: string) {
  const gstin = v.gstin?.trim();
  const pan = v.pan?.trim();
  if (gstin) {
    const dupe = await prisma.customer.findFirst({
      where: { gstin, id: excludeId ? { not: excludeId } : undefined },
      select: { customerName: true },
    });
    if (dupe)
      throw new Error(`GSTIN already used by customer "${dupe.customerName}"`);
  }
  if (pan) {
    const dupe = await prisma.customer.findFirst({
      where: { pan, id: excludeId ? { not: excludeId } : undefined },
      select: { customerName: true },
    });
    if (dupe)
      throw new Error(`PAN already used by customer "${dupe.customerName}"`);
  }
}

function toData(v: CustomerFormValues) {
  const s = (x?: string | null) => (x?.trim() ? x.trim() : null);
  return {
    customerName: v.customerName.trim(),
    customerGroup: s(v.customerGroup),
    classification: s(v.classification),
    territory: s(v.territory),
    gstin: s(v.gstin),
    pan: s(v.pan),
    aadhaar: s(v.aadhaar),
    currency: s(v.currency) ?? "INR",
    contactPerson: s(v.contactPerson),
    phone: s(v.phone),
    email: s(v.email),
    addressLine1: s(v.addressLine1),
    addressLine2: s(v.addressLine2),
    city: s(v.city),
    state: s(v.state),
    country: s(v.country),
    postalCode: s(v.postalCode),
    priceList: s(v.priceList),
    discountPct: v.discountPct ?? null,
    paymentTerms: s(v.paymentTerms),
    creditDays: v.creditDays ?? null,
    creditLimit: v.creditLimit ?? null,
    dealerId: v.dealerId?.trim() || null,
    disabled: v.disabled,
  };
}

async function nextCode() {
  const last = await prisma.customer.findFirst({
    where: { code: { startsWith: "CUST-" } },
    orderBy: { code: "desc" },
    select: { code: true },
  });
  const n = last?.code ? parseInt(last.code.slice(5), 10) || 0 : 0;
  return `CUST-${String(n + 1).padStart(5, "0")}`;
}

export async function listCustomers(
  p: ListParams,
  filters: { approvalStatus?: string; classification?: string } = {},
): Promise<ListResponse<Customer>> {
  const and: Prisma.CustomerWhereInput[] = [];
  if (p.search)
    and.push({
      OR: [
        { customerName: { contains: p.search, mode: "insensitive" } },
        { code: { contains: p.search, mode: "insensitive" } },
        { gstin: { contains: p.search, mode: "insensitive" } },
        { territory: { contains: p.search, mode: "insensitive" } },
      ],
    });
  if (filters.approvalStatus)
    and.push({ approvalStatus: filters.approvalStatus as never });
  if (filters.classification) and.push({ classification: filters.classification });
  const where: Prisma.CustomerWhereInput = and.length ? { AND: and } : {};
  const orderBy = parseSort(p.sort, SORTABLE, { customerName: "asc" });

  const [rows, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
    }),
    prisma.customer.count({ where }),
  ]);

  return { rows: rows.map(toItem), total, page: p.page, limit: p.limit };
}

export async function customerOptions() {
  const rows = await prisma.customer.findMany({
    where: { disabled: false, approvalStatus: "APPROVED" },
    orderBy: { customerName: "asc" },
    select: { id: true, customerName: true },
  });
  return rows;
}

export async function getCustomerById(
  id: string,
): Promise<CustomerDetail | null> {
  const r = await prisma.customer.findUnique({
    where: { id },
    include: { documents: true, dealer: { select: { name: true } } },
  });
  return r ? toDetail(r) : null;
}

export async function createCustomer(
  values: CustomerFormValues,
  by?: string | null,
): Promise<CustomerDetail> {
  const name = values.customerName.trim();
  const dupe = await prisma.customer.findFirst({
    where: { customerName: name },
  });
  if (dupe) throw new Error(`Customer "${name}" already exists`);
  await assertUniqueTaxIds(values);
  const r = await prisma.customer.create({
    data: { ...toData(values), code: await nextCode(), createdBy: by ?? null },
    include: { documents: true, dealer: { select: { name: true } } },
  });
  // New customers wait for approval — put them in the approvers' inbox.
  await createApprovalRequest({
    docType: "Customer", docId: r.id, docLabel: r.code ?? r.customerName, title: r.customerName, area: "selling",
    href: `/selling/customers/${r.id}`, requestedByName: by ?? null,
  });
  return toDetail(r);
}

export async function updateCustomer(
  id: string,
  values: CustomerFormValues,
): Promise<CustomerDetail> {
  const existing = await prisma.customer.findUnique({ where: { id } });
  if (!existing) throw new Error("Customer not found");
  const name = values.customerName.trim();
  if (name !== existing.customerName) {
    const dupe = await prisma.customer.findFirst({
      where: { customerName: name },
    });
    if (dupe) throw new Error(`Customer "${name}" already exists`);
  }
  // A non-finance editor sees a masked PAN; never write the mask back.
  if (isMasked(values.pan)) values.pan = existing.pan ?? "";
  await assertUniqueTaxIds(values, id);
  const r = await prisma.customer.update({
    where: { id },
    data: toData(values),
    include: { documents: true, dealer: { select: { name: true } } },
  });
  return toDetail(r);
}

export async function deleteCustomer(id: string): Promise<void> {
  try {
    await prisma.customer.delete({ where: { id } });
  } catch {
    throw new Error(
      "Can't delete — this customer has transactions. Disable it instead.",
    );
  }
}

// ---- approval workflow (Sales creates → Manager approves; Finance = credit) ----

export async function approveCustomer(
  id: string,
  approver?: string,
  approverRole?: string,
  // Dynamic approve rights from the Role Access matrix (computed at the route).
  perms?: { canApprove: boolean; canApproveFinance: boolean },
) {
  const c = await prisma.customer.findUnique({ where: { id } });
  if (!c) throw new Error("Customer not found");
  // Maker-checker: Selling approves; a customer with a credit limit additionally
  // needs Finance (Accounts) to sign off the credit terms. Dynamic via the
  // matrix; falls back to the legacy role gate when perms aren't supplied.
  const needsFinance = c.creditLimit != null && Number(c.creditLimit) > 0;
  const ar = approverRole ?? "";
  const mayApprove = perms
    ? (needsFinance ? perms.canApproveFinance : perms.canApprove)
    : ar === "ADMIN" ||
      (needsFinance ? ar === "ACCOUNTS" : ar === "DIRECTOR" || ar === "ACCOUNTS");
  if (!mayApprove)
    throw new Error(
      needsFinance
        ? "This customer has a credit limit — Finance (Accounts) or Admin must approve the credit terms."
        : "Only the Director, Finance or Admin can approve a customer.",
    );
  assertDifferentApprover(c.createdBy, approver, approverRole);
  await prisma.$transaction(async (tx) => {
    await tx.customer.update({
      where: { id },
      data: {
        approvalStatus: "APPROVED",
        approvedBy: approver ?? null,
        approvedAt: new Date(),
        rejectedReason: null,
      },
    });
    await recordAudit(tx, {
      entity: "Customer",
      entityId: id,
      entityLabel: c.customerName,
      action: "APPROVED",
      actor: approver,
    });
  });
  await resolveApprovalRequest({ docType: "Customer", docId: id, status: "APPROVED", decidedByName: approver ?? null });
}

export async function rejectCustomer(id: string, reason?: string, by?: string) {
  const c = await prisma.customer.findUnique({ where: { id } });
  if (!c) throw new Error("Customer not found");
  await prisma.$transaction(async (tx) => {
    await tx.customer.update({
      where: { id },
      data: {
        approvalStatus: "REJECTED",
        rejectedReason: reason?.trim() || null,
        approvedBy: null,
        approvedAt: null,
      },
    });
    await recordAudit(tx, {
      entity: "Customer",
      entityId: id,
      entityLabel: c.customerName,
      action: "REJECTED",
      actor: by,
      reason,
    });
  });
  await resolveApprovalRequest({ docType: "Customer", docId: id, status: "REJECTED", decidedByName: by ?? null });
}

export async function suspendCustomer(id: string) {
  const c = await prisma.customer.findUnique({ where: { id } });
  if (!c) throw new Error("Customer not found");
  if (c.approvalStatus !== "APPROVED")
    throw new Error("Only an approved customer can be suspended");
  await prisma.$transaction(async (tx) => {
    await tx.customer.update({
      where: { id },
      data: { approvalStatus: "SUSPENDED" },
    });
    await recordAudit(tx, {
      entity: "Customer",
      entityId: id,
      entityLabel: c.customerName,
      action: "SUSPENDED",
    });
  });
}

export async function reactivateCustomer(id: string) {
  const c = await prisma.customer.findUnique({ where: { id } });
  if (!c) throw new Error("Customer not found");
  if (c.approvalStatus !== "SUSPENDED")
    throw new Error("Only a suspended customer can be reactivated");
  await prisma.$transaction(async (tx) => {
    await tx.customer.update({
      where: { id },
      data: { approvalStatus: "APPROVED" },
    });
    await recordAudit(tx, {
      entity: "Customer",
      entityId: id,
      entityLabel: c.customerName,
      action: "REACTIVATED",
    });
  });
}

// ---- documents ----

export async function addCustomerDocument(
  customerId: string,
  doc: {
    docType: string;
    fileName: string;
    fileUrl: string;
    uploadedBy?: string;
  },
) {
  const c = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!c) throw new Error("Customer not found");
  await prisma.customerDocument.create({
    data: {
      customerId,
      docType: doc.docType.trim() || "Other",
      fileName: doc.fileName.trim(),
      fileUrl: doc.fileUrl.trim(),
      uploadedBy: doc.uploadedBy ?? null,
    },
  });
}

export async function removeCustomerDocument(docId: string) {
  await prisma.customerDocument.delete({ where: { id: docId } });
}
