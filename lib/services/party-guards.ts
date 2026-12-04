import { prisma } from "@/lib/prisma";

// Server-side guards so a document can't be raised against a disabled item or an
// inactive/unapproved party — the UI filters these out, but the API must enforce
// it too (never trust the client).

export async function assertItemsActive(itemIds: string[]) {
  const ids = Array.from(new Set(itemIds.filter(Boolean)));
  if (!ids.length) return;
  const blocked = await prisma.item.findMany({
    where: {
      id: { in: ids },
      OR: [{ disabled: true }, { lifecycleStatus: { not: "ACTIVE" } }],
    },
    select: { itemCode: true },
  });
  if (blocked.length)
    throw new Error(
      `Draft/inactive item(s) can't be used on a document: ${blocked
        .map((d) => d.itemCode)
        .join(", ")}`,
    );
}

// Active + allowed for a specific use (canPurchase / canSell / …).
async function assertItemsAllowed(
  itemIds: string[],
  flag: "canPurchase" | "canSell",
  verb: string,
) {
  await assertItemsActive(itemIds);
  const ids = Array.from(new Set(itemIds.filter(Boolean)));
  if (!ids.length) return;
  const notAllowed = await prisma.item.findMany({
    where: { id: { in: ids }, [flag]: false },
    select: { itemCode: true },
  });
  if (notAllowed.length)
    throw new Error(
      `These item(s) aren't flagged to ${verb}: ${notAllowed
        .map((d) => d.itemCode)
        .join(", ")}`,
    );
}

export const assertItemsPurchasable = (ids: string[]) =>
  assertItemsAllowed(ids, "canPurchase", "purchase");
export const assertItemsSellable = (ids: string[]) =>
  assertItemsAllowed(ids, "canSell", "sell");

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
// who created the document. Admin is exempt — the owner may create AND approve;
// the control still binds every non-admin role.
export function assertDifferentApprover(
  createdBy: string | null | undefined,
  approver: string | null | undefined,
  approverRole?: string | null,
) {
  if (approverRole === "ADMIN") return;
  if (createdBy && approver && createdBy === approver)
    throw new Error(
      "Separation of duties: the approver must be different from the person who created this document",
    );
}
