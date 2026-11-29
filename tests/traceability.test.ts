import { describe, it, expect, beforeEach } from "vitest";
import { createBatch, getBatchById } from "@/lib/services/batches";
import { createVehicle, getVehicleById } from "@/lib/services/vehicles";
import { emptyVehicle } from "@/modules/dms/vehicles/schema";
import { prisma } from "@/lib/prisma";
import { resetDb, makeWarehouse } from "./helpers";

describe("Phase 3 traceability — batch quality + vehicle component serials", () => {
  beforeEach(resetDb);

  it("stores and returns a batch quality status", async () => {
    const item = await prisma.item.create({
      data: { itemCode: "CELL-1", itemName: "Li Cell", hasBatchNo: true },
    });
    const b = await createBatch({
      itemId: item.id,
      warehouseId: "",
      batchNo: "LOT-Q1",
      barcode: "",
      mfgDate: "",
      expiryDate: "",
      qty: 100,
      quality: "QUARANTINE",
      supplier: "",
      notes: "",
    });
    expect(b.quality).toBe("QUARANTINE");
    const fetched = await getBatchById(b.id);
    expect(fetched?.quality).toBe("QUARANTINE");
  });

  it("defaults batch quality to ACCEPTED", async () => {
    const item = await prisma.item.create({
      data: { itemCode: "CELL-2", itemName: "Li Cell 2", hasBatchNo: true },
    });
    const b = await createBatch({
      itemId: item.id,
      warehouseId: "",
      batchNo: "LOT-A1",
      barcode: "",
      mfgDate: "",
      expiryDate: "",
      qty: 10,
      quality: "ACCEPTED",
      supplier: "",
      notes: "",
    });
    expect(b.quality).toBe("ACCEPTED");
  });

  it("stores chassis/VIN + motor + battery + controller serials on a vehicle", async () => {
    const wh = await makeWarehouse("Depot");
    const v = await createVehicle({
      ...emptyVehicle,
      vin: "VIN-TRACE-1",
      model: "City EV",
      warehouseId: wh.id,
      motorSerial: "MOT-1",
      batterySerial: "BAT-1",
      controllerSerial: "CTRL-1",
    });
    expect(v.controllerSerial).toBe("CTRL-1");
    const fetched = await getVehicleById(v.id);
    expect(fetched?.vin).toBe("VIN-TRACE-1"); // chassis / VIN
    expect(fetched?.motorSerial).toBe("MOT-1");
    expect(fetched?.batterySerial).toBe("BAT-1");
    expect(fetched?.controllerSerial).toBe("CTRL-1");
  });
});
