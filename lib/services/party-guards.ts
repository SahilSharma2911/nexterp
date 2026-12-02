import { prisma } from "@/lib/prisma";

// Server-side guards so a document can't be raised against a disabled item or an
// inactive/unapproved party — the UI filters these out, but the API must enforce
// it too (never trust the client).

export async function assertItemsActive(itemIds: string[]) {
  const ids = Array.from(new Set(itemIds.filter(Boolean)));
  if (!ids.length) return;
  const disabled = await prisma.item.findMany({
    where: { id: { in: ids }, disabled: true },
    select: { itemCode: true },
  });
  if (disabled.length)
    throw new Error(
      `Disabled item(s) can't be used on a document: ${disabled
        .map((d) => d.itemCode)
        .join(", ")}`,
    );
}

export async function assertSupplierActive(supplierId: string) {
  const s = await prisma.supplier.findUnique({
    where: { id: supplierId },
    select: { approvalStatus: true, disabled: true },
  });
  if (!s) throw new Error("Supplier not found");
  if (s.disabled || s.approvalStatus !== "APPROVED")
    throw new Error(
      "Supplier is on hold or not approved — it can't be used on a new document",
    );
}

export async function assertCustomerActive(customerId: string) {
  const c = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { approvalStatus: true, disabled: true },
  });
  if (!c) throw new Error("Customer not found");
  if (c.disabled || c.approvalStatus !== "APPROVED")
    throw new Error(
      "Customer is on hold or not approved — it can't be used on a new document",
    );
}

// Maker-checker / separation-of-duties: the person approving must not be the one
// who created the document.
export function assertDifferentApprover(
  createdBy: string | null | undefined,
  approver: string | null | undefined,
) {
  if (createdBy && approver && createdBy === approver)
    throw new Error(
      "Separation of duties: the approver must be different from the person who created this document",
    );
}
