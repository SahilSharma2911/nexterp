import { describe, it, expect, beforeEach } from "vitest";
import {
  sendRequestToProduction,
  listBuildRequests,
} from "@/lib/services/allocation";
import { prisma } from "@/lib/prisma";
import { resetDb } from "./helpers";

describe("B-5 build requests (dealer/distributor demand → production)", () => {
  beforeEach(resetDb);

  it("hands a distributor shortfall to the production inbox", async () => {
    const dist = await prisma.dealer.create({
      data: { code: "DIST-1", name: "North Distributor", partyType: "DISTRIBUTOR" },
    });
    const req = await prisma.allocationRequest.create({
      data: {
        name: "ALLOC-T-1",
        dealerId: dist.id,
        model: "Scooter X",
        qty: 10,
        qtyAllocated: 3,
        priority: 1,
        status: "PARTIAL",
      },
    });

    await sendRequestToProduction(req.id);

    const builds = await listBuildRequests();
    expect(builds).toHaveLength(1);
    expect(builds[0].dealer).toBe("North Distributor");
    expect(builds[0].dealerType).toBe("DISTRIBUTOR");
    expect(builds[0].shortfall).toBe(7); // 10 − 3
  });

  it("refuses to send when the request is already covered", async () => {
    const d = await prisma.dealer.create({
      data: { code: "D-2", name: "Dealer Two" },
    });
    const req = await prisma.allocationRequest.create({
      data: {
        name: "ALLOC-T-2",
        dealerId: d.id,
        model: "M",
        qty: 5,
        qtyAllocated: 5,
        status: "FULFILLED",
      },
    });
    await expect(sendRequestToProduction(req.id)).rejects.toThrow(
      /already closed|nothing short/i,
    );
  });

  it("the inbox only shows open requests sent to production", async () => {
    const d = await prisma.dealer.create({
      data: { code: "D-3", name: "Dealer Three" },
    });
    await prisma.allocationRequest.create({
      data: {
        name: "ALLOC-T-3",
        dealerId: d.id,
        model: "M",
        qty: 5,
        qtyAllocated: 2,
        status: "PARTIAL",
        sentToProduction: true,
        sentToProductionAt: new Date(),
      },
    });
    // fulfilled — must not appear even though flagged
    await prisma.allocationRequest.create({
      data: {
        name: "ALLOC-T-4",
        dealerId: d.id,
        model: "M",
        qty: 5,
        qtyAllocated: 5,
        status: "FULFILLED",
        sentToProduction: true,
      },
    });
    // not sent — must not appear
    await prisma.allocationRequest.create({
      data: { name: "ALLOC-T-5", dealerId: d.id, model: "M", qty: 5, status: "PENDING" },
    });

    const builds = await listBuildRequests();
    expect(builds.map((b) => b.name)).toEqual(["ALLOC-T-3"]);
    expect(builds[0].dealerType).toBe("DEALER"); // default
  });
});
