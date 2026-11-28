import { describe, it, expect, beforeEach } from "vitest";
import {
  createWarehouse,
  updateWarehouse,
  getWarehouseById,
} from "@/lib/services/warehouses";
import { emptyWarehouse } from "@/features/warehouses/schema";
import { prisma } from "@/lib/prisma";
import { resetDb } from "./helpers";

const form = (over = {}) => ({ ...emptyWarehouse, warehouseName: "WH", ...over });

describe("warehouses — kind + dealer mapping", () => {
  beforeEach(resetDb);

  it("stores location type and kind", async () => {
    const w = await createWarehouse(
      form({
        warehouseName: "Central EV Warehouse",
        warehouseType: "Finished Goods",
        warehouseKind: "Central",
      }),
    );
    expect(w.warehouseType).toBe("Finished Goods");
    expect(w.warehouseKind).toBe("Central");
    expect(w.dealerName).toBeNull();
  });

  it("links a Dealer-kind warehouse to its dealer and resolves the name", async () => {
    const dealer = await prisma.dealer.create({
      data: { code: "DLR-1", name: "Pune Motors" },
    });
    const w = await createWarehouse(
      form({
        warehouseName: "Pune Dealer Store",
        warehouseKind: "Dealer",
        dealerId: dealer.id,
      }),
    );
    expect(w.warehouseKind).toBe("Dealer");
    expect(w.dealerId).toBe(dealer.id);
    expect(w.dealerName).toBe("Pune Motors");
  });

  it("clears the dealer link when the kind isn't Dealer", async () => {
    const dealer = await prisma.dealer.create({
      data: { code: "DLR-2", name: "Nagpur Motors" },
    });
    const w = await createWarehouse(
      form({
        warehouseName: "Mixed",
        warehouseKind: "Central",
        dealerId: dealer.id, // should be ignored for non-Dealer kind
      }),
    );
    expect(w.dealerId).toBeNull();

    const w2 = await updateWarehouse(w.id, {
      ...form({ warehouseName: "Mixed", warehouseKind: "Dealer", dealerId: dealer.id }),
    });
    expect(w2.dealerId).toBe(dealer.id);
  });

  it("unlinks warehouses when their dealer is deleted (SetNull)", async () => {
    const dealer = await prisma.dealer.create({
      data: { code: "DLR-3", name: "Temp" },
    });
    const w = await createWarehouse(
      form({ warehouseName: "Temp Store", warehouseKind: "Dealer", dealerId: dealer.id }),
    );
    await prisma.dealer.delete({ where: { id: dealer.id } });
    const after = await getWarehouseById(w.id);
    expect(after?.dealerId).toBeNull();
  });
});
