import { describe, expect, it } from "vitest";
import { CHANNEL_RESERVATION_TYPE, planApproval } from "@/features/item-requests/logic";

// Pure approval rules for Item Requests (no DB).

describe("planApproval", () => {
  it("approves in full when stock covers every line", () => {
    const p = planApproval([
      { id: "a", requestedQty: 200, available: 1000 },
      { id: "b", requestedQty: 50, available: 50 },
    ]);
    expect(p.full).toBe(true);
    expect(p.totalApproved).toBe(250);
    expect(p.lines.map((l) => l.shortage)).toEqual([0, 0]);
  });

  it("caps at available and reports the shortage (partial approval)", () => {
    const p = planApproval([{ id: "a", requestedQty: 300, available: 120 }]);
    expect(p.full).toBe(false);
    expect(p.lines[0]).toEqual({ id: "a", approvedQty: 120, shortage: 180 });
  });

  it("never approves above the request or the stock, whatever the approver types", () => {
    const p = planApproval([
      { id: "a", requestedQty: 10, available: 100, approveQty: 50 },
      { id: "b", requestedQty: 10, available: 4, approveQty: 8 },
      { id: "c", requestedQty: 10, available: 100, approveQty: -5 },
    ]);
    expect(p.lines.map((l) => l.approvedQty)).toEqual([10, 4, 0]);
    expect(p.totalApproved).toBe(14);
  });

  it("files dealer and distributor holds together, apart from manufacturing", () => {
    expect(CHANNEL_RESERVATION_TYPE.DEALER).toBe("Dealer Request");
    expect(CHANNEL_RESERVATION_TYPE.DISTRIBUTOR).toBe("Dealer Request");
    expect(CHANNEL_RESERVATION_TYPE.MANUFACTURING).toBe("Work Order");
    expect(CHANNEL_RESERVATION_TYPE.INDEPENDENT_CUSTOMER).toBe("Independent Customer");
  });
});
