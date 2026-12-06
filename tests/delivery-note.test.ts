import { describe, it, expect, beforeEach } from "vitest";
import {
  createDeliveryNote,
  submitDeliveryNote,
  getDeliveryNote,
  dispatchDeliveryNote,
  setDeliveryInTransit,
  confirmDeliveryReceipt,
  flagDeliveryException,
  getDeliveryOverview,
  getDeliveryBreakdowns,
  getDeliveryNoteForPrint,
} from "@/lib/services/delivery-note";
import { prisma } from "@/lib/prisma";
import { resetDb, makeItem, makeWarehouse, stockIn } from "./helpers";

async function setup(suffix: string) {
  const wh = await makeWarehouse(`WH-${suffix}`);
  const customer = await prisma.customer.create({
    data: { customerName: `Cust-${suffix}`, approvalStatus: "APPROVED" },
  });
  const item = await makeItem(`DN-${suffix}`, 100);
  await stockIn(item.id, wh.id, 10, 100);
  return { wh, customer, item };
}

async function makeNote(suffix: string) {
  const { wh, customer, item } = await setup(suffix);
  const { id } = await createDeliveryNote({
    customerId: customer.id,
    warehouseId: wh.id,
    salesOrderId: null,
    transporter: "BlueDart",
    vehicleNo: "MH-01-AB-1234",
    driverName: "Ravi",
    destination: "Pune",
    items: [
      {
        itemId: item.id,
        qty: 2,
        rate: 150,
        vin: "VIN-123",
        motorSerial: "MOT-9",
        batterySerial: "BAT-7",
      },
    ],
  });
  return { id };
}

describe("delivery note dispatch lifecycle (P6)", () => {
  beforeEach(resetDb);

  it("captures transport + per-EV serials", async () => {
    const { id } = await makeNote("CAP");
    const dn = await getDeliveryNote(id);
    expect(dn!.transporter).toBe("BlueDart");
    expect(dn!.vehicleNo).toBe("MH-01-AB-1234");
    expect(dn!.items[0].vin).toBe("VIN-123");
    expect(dn!.items[0].motorSerial).toBe("MOT-9");
    expect(dn!.deliveryStatus).toBe("NOT_DISPATCHED");
  });

  it("can't dispatch before submit", async () => {
    const { id } = await makeNote("PRE");
    await expect(dispatchDeliveryNote(id, {})).rejects.toThrow(/submit/i);
  });

  it("dispatch → in transit → confirm receipt", async () => {
    const { id } = await makeNote("FLOW");
    await submitDeliveryNote(id);
    await dispatchDeliveryNote(id, { vehicleNo: "GJ-05-ZZ-1" });
    let dn = await getDeliveryNote(id);
    expect(dn!.deliveryStatus).toBe("DISPATCHED");
    expect(dn!.dispatchedAt).not.toBeNull();
    expect(dn!.vehicleNo).toBe("GJ-05-ZZ-1");

    await setDeliveryInTransit(id);
    dn = await getDeliveryNote(id);
    expect(dn!.deliveryStatus).toBe("IN_TRANSIT");

    await confirmDeliveryReceipt(id, "dealer-store@seeka.test");
    dn = await getDeliveryNote(id);
    expect(dn!.deliveryStatus).toBe("DELIVERED");
    expect(dn!.receivedBy).toBe("dealer-store@seeka.test");
    expect(dn!.deliveredAt).not.toBeNull();
  });

  it("exception can be flagged then resolved by confirming", async () => {
    const { id } = await makeNote("EXC");
    await submitDeliveryNote(id);
    await dispatchDeliveryNote(id, {});
    await flagDeliveryException(id, "Damaged in transit");
    let dn = await getDeliveryNote(id);
    expect(dn!.deliveryStatus).toBe("EXCEPTION");
    expect(dn!.exceptionNote).toBe("Damaged in transit");

    await confirmDeliveryReceipt(id, "store@seeka.test");
    dn = await getDeliveryNote(id);
    expect(dn!.deliveryStatus).toBe("DELIVERED");
    expect(dn!.exceptionNote).toBeNull();
  });

  it("can't flag exception once delivered", async () => {
    const { id } = await makeNote("DONE");
    await submitDeliveryNote(id);
    await dispatchDeliveryNote(id, {});
    await confirmDeliveryReceipt(id, "x");
    await expect(flagDeliveryException(id, "late")).rejects.toThrow(
      /already confirmed/i,
    );
  });

  it("delivery overview rolls up dispatched value, status and margin", async () => {
    const { id } = await makeNote("OVW"); // 2 units @150 sell, cost 100 each
    await submitDeliveryNote(id);

    let ov = await getDeliveryOverview();
    expect(ov.noteCount).toBe(1);
    expect(ov.dispatchedValue).toBe(300); // 2 × 150
    expect(ov.unitsShipped).toBe(2);
    expect(ov.margin).toBe(100); // 300 sell − 200 cogs
    expect(ov.inTransit).toBe(0);
    expect(ov.delivered).toBe(0);

    await dispatchDeliveryNote(id, {});
    ov = await getDeliveryOverview();
    expect(ov.inTransit).toBe(1);

    await confirmDeliveryReceipt(id, "store@seeka.test");
    ov = await getDeliveryOverview();
    expect(ov.inTransit).toBe(0);
    expect(ov.delivered).toBe(1);

    const bd = await getDeliveryBreakdowns();
    expect(bd.byCustomer).toHaveLength(1);
    expect(bd.byCustomer[0].notes).toBe(1);
    expect(bd.byCustomer[0].units).toBe(2);
    expect(bd.byCustomer[0].value).toBe(300);
    expect(bd.byCustomer[0].delivered).toBe(1);
    expect(bd.byWarehouse).toHaveLength(1);
    expect(bd.byWarehouse[0].units).toBe(2);
  });

  it("builds the Delivery Challan document with transport + per-unit serials", async () => {
    const { id } = await makeNote("CHL"); // qty 2 @150, VIN-123/MOT-9/BAT-7, BlueDart
    const dn = await getDeliveryNoteForPrint(id);
    expect(dn).not.toBeNull();
    expect(dn!.transporter).toBe("BlueDart");
    expect(dn!.vehicleNo).toBe("MH-01-AB-1234");
    expect(dn!.destination).toBe("Pune");
    expect(dn!.totalQty).toBe(2);
    expect(dn!.items).toHaveLength(1);
    expect(dn!.items[0].vin).toBe("VIN-123");
    expect(dn!.items[0].motorSerial).toBe("MOT-9");
    expect(dn!.customer.name).toContain("Cust-CHL");
    expect(
      await getDeliveryNoteForPrint("00000000-0000-0000-0000-000000000000"),
    ).toBeNull();
  });
});
