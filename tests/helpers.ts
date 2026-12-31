import { prisma } from "@/lib/prisma";
import { postStockLedger } from "@/lib/stock-ledger";

// Wipe everything the DMS + the core engines it uses can touch, in FK order.
export async function resetDb() {
  // CRM (references dealers / users / vehicles) — cleared first.
  await prisma.loginAttempt.deleteMany();
  await prisma.emailSettings.deleteMany();
  await prisma.whatsAppSettings.deleteMany();
  await prisma.userInvite.deleteMany();
  await prisma.crmComplaintNote.deleteMany();
  await prisma.crmComplaint.deleteMany();
  await prisma.crmMessageTemplate.deleteMany();
  await prisma.bookingDocument.deleteMany();
  await prisma.bookingPayment.deleteMany(); // FK to booking (cascades anyway)
  await prisma.notificationRead.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.communicationLog.deleteMany();
  await prisma.crmDuplicateDismissal.deleteMany();
  await prisma.crmApiKey.deleteMany();
  await prisma.metaLeadEvent.deleteMany();
  await prisma.metaLeadPage.deleteMany();
  await prisma.metaLeadSettings.deleteMany();
  await prisma.leadRoutingSettings.deleteMany();
  await prisma.crmVehiclePrice.deleteMany();
  await prisma.followUp.deleteMany();
  await prisma.testDrive.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.quotation.deleteMany();
  await prisma.crmActivity.deleteMany();
  await prisma.leadAssignment.deleteMany();
  await prisma.lead.deleteMany();
  await prisma.crmCustomer.deleteMany();
  await prisma.dealerPinCode.deleteMany();
  await prisma.dealerTarget.deleteMany();
  await prisma.user.deleteMany();
  await prisma.subsidyClaim.deleteMany();
  await prisma.subsidyScheme.deleteMany();
  await prisma.creditNote.deleteMany(); // FK to claim (set null)
  await prisma.claimEvent.deleteMany(); // cascades with claim anyway
  await prisma.warrantyClaim.deleteMany();
  await prisma.warranty.deleteMany();
  await prisma.serviceAppointment.deleteMany(); // FK to jobCard + vehicle
  await prisma.jobCard.deleteMany(); // cascades parts + labor
  await prisma.technician.deleteMany();
  await prisma.serviceBay.deleteMany();
  await prisma.allocationRequest.deleteMany(); // FK to dealer
  await prisma.allocationRule.deleteMany();
  await prisma.recallItem.deleteMany(); // FK to vehicle + campaign
  await prisma.recallCampaign.deleteMany();
  await prisma.pdi.deleteMany(); // cascades items/photos/defects/signoffs/events
  await prisma.gatePass.deleteMany(); // cascades items/photos/events
  await prisma.handover.deleteMany(); // cascades items/photos/events
  await prisma.vehicle.deleteMany();
  await prisma.dealer.deleteMany();
  await prisma.gLEntry.deleteMany();
  await prisma.stockEntry.deleteMany(); // cascades StockEntryDetail (FK to item)
  await prisma.purchaseReceipt.deleteMany(); // cascades PR items (FK to item)
  await prisma.purchaseRequisition.deleteMany(); // cascades requisition items (FK to item)
  await prisma.paymentEntry.deleteMany(); // FK to supplier/customer/account
  await prisma.purchaseInvoice.deleteMany(); // FK to supplier
  await prisma.salesInvoice.deleteMany(); // FK to customer
  await prisma.deliveryNote.deleteMany(); // cascades items (FK to customer/SO)
  await prisma.salesOrder.deleteMany(); // cascades items (FK to customer)
  await prisma.purchaseOrder.deleteMany(); // cascades items (FK to supplier)
  await prisma.supplier.deleteMany(); // cascades supplier documents
  await prisma.customer.deleteMany();
  await prisma.stockLedgerEntry.deleteMany(); // FK to batch
  await prisma.outbox.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.rolePermission.deleteMany();
  await prisma.materialPlanRun.deleteMany();
  await prisma.stockHold.deleteMany();
  await prisma.stockHoldEvent.deleteMany();
  await prisma.serialGenealogy.deleteMany();
  await prisma.batch.deleteMany();
  await prisma.serialNo.deleteMany();
  await prisma.bin.deleteMany();
  await prisma.account.deleteMany();
  await prisma.productionPlan.deleteMany(); // cascades plan items (FK to item/bom/wo)
  await prisma.workOrder.deleteMany(); // cascades work-order items (FK to item/bom)
  await prisma.bom.deleteMany(); // cascades bom items + explosion (FK to item)
  await prisma.item.deleteMany();
  await prisma.storageBin.deleteMany(); // physical bins (FK to rack + warehouse)
  await prisma.rack.deleteMany(); // physical racks (FK to warehouse)
  await prisma.warehouse.deleteMany();
  await prisma.territory.deleteMany();
  await prisma.region.deleteMany();
}

export function makeWarehouse(name = "Test Store") {
  return prisma.warehouse.create({ data: { warehouseName: name } });
}

export function makeItem(itemCode = "PART-1", rate = 100) {
  return prisma.item.create({
    data: { itemCode, itemName: `Item ${itemCode}`, valuationRate: rate },
  });
}

// The accounts the DMS job card + others post to.
export async function seedAccounts() {
  const rows: [string, string, string][] = [
    ["Debtors", "Receivable", "ASSET"],
    ["Sales", "Income Account", "INCOME"],
    ["Service Income", "Income Account", "INCOME"],
    ["Vehicle Sales", "Income Account", "INCOME"],
    ["Accessory Sales", "Income Account", "INCOME"],
    ["Creditors", "Payable", "LIABILITY"],
    ["Bank", "Bank", "ASSET"],
    ["Cash", "Cash", "ASSET"],
    ["Cost of Goods Sold", "Expense Account", "EXPENSE"],
  ];
  for (const [accountName, accountType, rootType] of rows) {
    await prisma.account.create({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data: { accountName, accountType, rootType: rootType as any },
    });
  }
}

// Receive stock so a later issue won't fail on insufficient balance.
export async function stockIn(
  itemId: string,
  warehouseId: string,
  qty: number,
  rate: number,
) {
  await prisma.$transaction(async (tx) => {
    await postStockLedger(tx, {
      itemId,
      warehouseId,
      actualQty: qty,
      incomingRate: rate,
      voucherType: "Opening",
      voucherNo: "TEST-IN",
      postingAt: new Date(),
    });
  });
}

export async function binQty(itemId: string, warehouseId: string) {
  const bin = await prisma.bin.findUnique({
    where: { itemId_warehouseId: { itemId, warehouseId } },
  });
  return bin?.actualQty ?? 0;
}

export async function glFor(voucherNo: string) {
  return prisma.gLEntry.findMany({
    where: { voucherNo },
    include: { account: { select: { accountName: true } } },
    orderBy: { createdAt: "asc" },
  });
}

export function makeVehicle(vin = "VIN-TEST-1", extra: Record<string, unknown> = {}) {
  return prisma.vehicle.create({
    data: { vin, model: "Test EV", status: "IN_STOCK", ...extra },
  });
}
