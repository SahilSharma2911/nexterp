/**
 * Seeds an open warranty claim and runs the "Warranty issue" allocation
 * end-to-end, so /stock/allocation/new has a claim to link and the dealer-routed
 * warranty flow can be seen working:
 *
 *   raise (PENDING) → approve → fulfil (free issue + recorded on claim) →
 *   dealer confirms receipt.
 *
 * Run:  npm run seed:warranty-issue   (local dev DB)
 */
import "dotenv/config";
import { prisma } from "../lib/prisma";
import { createClaim, submitClaim } from "../lib/services/warranty-claims";
import { createStockEntry, submitStockEntry } from "../lib/services/stock-entry";
import { createAllocationTrade } from "../lib/services/allocation-trade";
import {
  approveItemRequest,
  fulfilItemRequest,
  confirmDealerReceipt,
} from "../lib/services/item-requests";

async function main() {
  const warranty = await prisma.warranty.findFirst({
    include: { vehicle: { select: { vin: true } } },
  });
  if (!warranty) throw new Error("No warranty found — run `npm run seed:dms` first.");

  const part = await prisma.item.findFirst({
    where: { defaultWarehouseId: { not: null } },
    select: { id: true, itemCode: true, itemName: true, defaultWarehouseId: true },
  });
  if (!part?.defaultWarehouseId) throw new Error("No item with a home warehouse found.");

  const dealerWh = await prisma.warehouse.findFirst({
    where: { dealerId: { not: null } },
    select: { id: true, warehouseName: true, dealerId: true },
  });
  if (!dealerWh?.dealerId) throw new Error("No dealer warehouse found.");

  // 1) Open claim — status SUBMITTED so it shows in the allocation picker.
  const claim = await createClaim({
    warrantyId: warranty.id,
    claimType: "Warranty",
    claimCategory: "Component Failure",
    rootCause: "Battery module under-performing within warranty",
    correction: "Replace battery under warranty",
    claimAmount: 0,
    evidence: [],
    documents: [],
  } as Parameters<typeof createClaim>[0]);
  await submitClaim(claim.id);
  console.log(`\n1) Open claim  ${claim.name}  (vehicle ${warranty.vehicle.vin}) — SUBMITTED`);

  // 2) Make sure there's stock to issue from.
  const rcpt = await createStockEntry({
    purpose: "MATERIAL_RECEIPT",
    toWarehouseId: part.defaultWarehouseId,
    remarks: "Top-up for warranty-issue demo",
    items: [{
      itemId: part.id, qty: 5, basicRate: 1000, isFinishedItem: false,
      note: "demo", batchNo: "", batchExpiry: "", serials: "",
    }],
  } as Parameters<typeof createStockEntry>[0]);
  await submitStockEntry(rcpt.id);
  console.log(`2) Stock top-up ${rcpt.name} — +5 ${part.itemCode} into source store`);

  // 3) Raise the warranty issue → routed to the dealer, linked to the claim.
  const trade = await createAllocationTrade({
    purpose: "WARRANTY_ISSUE",
    dealerWarehouseId: dealerWh.id,
    warrantyClaimId: claim.id,
    remarks: "Battery replacement under warranty",
    items: [{ itemId: part.id, qty: 1 }],
  });
  console.log(`3) Raised ${trade.docs.join(", ")} — pending approval: ${trade.pending}`);

  const req = await prisma.itemRequest.findFirst({
    where: { name: trade.docs[0] },
    select: {
      id: true, name: true, status: true, channel: true, usage: true,
      dealerId: true, warrantyClaimId: true, targetWarehouseId: true,
    },
  });
  if (!req) throw new Error("Request not found after raise");
  console.log(
    `   → ${req.status} · channel=${req.channel} · usage=${req.usage} · ` +
      `dealer=${req.dealerId === dealerWh.dealerId ? "✓" : "✗"} · ` +
      `claim=${req.warrantyClaimId === claim.id ? "✓" : "✗"}`,
  );

  // 4) Approve (approves available qty) → 5) fulfil → 6) dealer confirms receipt.
  await approveItemRequest(req.id, {}, "ADMIN");
  console.log(`4) Approved ${req.name}`);
  await fulfilItemRequest(req.id, "Dispatched under warranty");
  console.log(`5) Fulfilled ${req.name} (free issue, ₹0)`);
  await confirmDealerReceipt(req.id, dealerWh.dealerId);
  console.log(`6) Dealer confirmed receipt`);

  const after = await prisma.itemRequest.findUnique({
    where: { id: req.id },
    select: { status: true, receivedAt: true },
  });
  const parts = await prisma.claimPart.findMany({
    where: { claimId: claim.id },
    select: { partName: true, qty: true },
  });
  console.log(
    `\nRESULT: status=${after?.status} · receivedAt=${after?.receivedAt ? "✓ set" : "✗"} · ` +
      `parts recorded on claim=${parts.length} (${parts.map((p) => `${p.partName}×${p.qty}`).join(", ")})\n`,
  );
  console.log(
    `Open /stock/allocation/new → "Warranty issue": the claim dropdown now lists ${claim.name}.\n`,
  );
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error("FAILED:", e.message ?? e);
    await prisma.$disconnect();
    process.exit(1);
  });
