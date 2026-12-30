import { describe, expect, it } from "vitest";
import {
  advanceLead,
  bookingStatusError,
  isAuthorizedFor,
  leadStatusError,
  normalizeMobile,
  pdiState,
  pickDealer,
  quoteStatusError,
  quoteTotals,
  slotsOverlap,
  testDriveStatusError,
  type RoutingCandidate,
} from "@/lib/crm-rules";
import {
  buildScope,
  canAssignDealer,
  canConfigure,
  customerWhere,
  dealerRecordWhere,
  leadWhere,
  resolveLevel,
} from "@/lib/crm-access";

// Pure CRM rules — no DB.

describe("CRM access scope", () => {
  const base = { id: "u1", name: "Asha", crmRole: null, dealerId: null, regionId: null };

  it("internal staff are central; dealer logins are their dealership", () => {
    expect(resolveLevel({ ...base, role: "SELLING" })).toBe("central");
    expect(resolveLevel({ ...base, role: "DEALER", dealerId: "d1" })).toBe("dealer");
    expect(resolveLevel({ ...base, role: "DEALER", crmRole: "SALES_EXECUTIVE", dealerId: "d1" })).toBe("sales");
    expect(resolveLevel({ ...base, role: "SELLING", crmRole: "REGIONAL_MANAGER" })).toBe("region");
  });

  it("central sees everything; a dealer only its own leads", () => {
    const central = buildScope({ ...base, role: "ADMIN" });
    expect(leadWhere(central)).toEqual({});
    expect(canConfigure(central)).toBe(true);

    const dealer = buildScope({ ...base, role: "DEALER", dealerId: "d1" });
    expect(leadWhere(dealer)).toEqual({ dealerId: { in: ["d1"] } });
    expect(customerWhere(dealer)).toEqual({ leads: { some: { dealerId: { in: ["d1"] } } } });
    expect(canConfigure(dealer)).toBe(false);
    expect(canAssignDealer(dealer)).toBe(false);
  });

  it("a sales executive sees only leads assigned to them", () => {
    const s = buildScope({ ...base, role: "DEALER", crmRole: "SALES_EXECUTIVE", dealerId: "d1" });
    expect(leadWhere(s)).toEqual({ dealerId: "d1", salespersonId: "u1" });
    expect(dealerRecordWhere(s)).toEqual({ lead: { dealerId: "d1", salespersonId: "u1" } });
  });

  it("a dealer login with no dealership sees nothing (never everything)", () => {
    const s = buildScope({ ...base, role: "DEALER" });
    expect(leadWhere(s)).toEqual({ dealerId: { in: [] } });
    const exec = buildScope({ ...base, role: "DEALER", crmRole: "SALES_EXECUTIVE" });
    expect(leadWhere(exec)).toEqual({ dealerId: { in: [] } });
  });

  it("a Seeka sales manager sees their dealers' leads and the unassigned queue", () => {
    const s = buildScope({ ...base, role: "SELLING", crmRole: "REGIONAL_MANAGER", regionId: "r1" }, ["d1", "d2"]);
    expect(leadWhere(s)).toEqual({ OR: [{ dealerId: { in: ["d1", "d2"] } }, { dealerId: null }] });
    expect(canAssignDealer(s)).toBe(true);
    expect(canConfigure(s)).toBe(false);
  });
});

describe("lead status", () => {
  it("blocks system-only and backwards-from-converted moves", () => {
    expect(leadStatusError("CONTACTED", "CONVERTED")).toMatch(/automatically/);
    expect(leadStatusError("CONTACTED", "ASSIGNED")).toMatch(/routing/);
    expect(leadStatusError("CONVERTED", "LOST")).toMatch(/converted/);
    expect(leadStatusError("LOST", "NEGOTIATION")).toMatch(/Re-open/);
    expect(leadStatusError("LOST", "CONTACT_PENDING")).toBeNull();
    expect(leadStatusError("INTERESTED", "LOST")).toBeNull();
  });

  it("events only move a lead forward", () => {
    expect(advanceLead("CONTACTED", "TEST_DRIVE_SCHEDULED")).toBe("TEST_DRIVE_SCHEDULED");
    expect(advanceLead("NEGOTIATION", "QUOTATION_SHARED")).toBeNull(); // would go back
    expect(advanceLead("CONVERTED", "BOOKING_INITIATED")).toBeNull();
    expect(advanceLead("LOST", "BOOKING_INITIATED")).toBeNull();
    expect(advanceLead("ON_HOLD", "CONTACTED")).toBe("CONTACTED");
  });
});

describe("quotations", () => {
  it("prices from the master and flags discounts above the limit", () => {
    expect(quoteTotals({ basePrice: 100000, discount: 2000, additionalCharges: 500, maxDiscount: 5000 })).toEqual({ total: 98500, needsApproval: false });
    expect(quoteTotals({ basePrice: 100000, discount: 8000, additionalCharges: 0, maxDiscount: 5000 }).needsApproval).toBe(true);
    expect(() => quoteTotals({ basePrice: 1000, discount: 2000, additionalCharges: 0, maxDiscount: 5000 })).toThrow();
  });

  it("can't share an over-limit draft or self-approve without rights", () => {
    expect(quoteStatusError("DRAFT", "SHARED", { needsApproval: true, canApprove: true })).toMatch(/approval/);
    expect(quoteStatusError("PENDING_APPROVAL", "APPROVED", { needsApproval: true, canApprove: false })).toMatch(/Only/);
    expect(quoteStatusError("PENDING_APPROVAL", "APPROVED", { needsApproval: true, canApprove: true })).toBeNull();
    expect(quoteStatusError("REJECTED", "SHARED", { needsApproval: false, canApprove: true })).toMatch(/can't/);
  });
});

describe("bookings", () => {
  it("only delivery completes a booking; cancelled is final", () => {
    expect(bookingStatusError("CONFIRMED", "COMPLETED")).toMatch(/delivered/);
    expect(bookingStatusError("CANCELLED", "CONFIRMED")).toMatch(/can't/);
    expect(bookingStatusError("INITIATED", "CONFIRMED")).toBeNull();
  });
});

describe("test drives", () => {
  it("completion needs feedback; reschedule needs a time", () => {
    expect(testDriveStatusError("SCHEDULED", "COMPLETED", {})).toMatch(/feedback/);
    expect(testDriveStatusError("SCHEDULED", "COMPLETED", { feedback: "Loved it", satisfaction: 5 })).toBeNull();
    expect(testDriveStatusError("SCHEDULED", "RESCHEDULED", {})).toMatch(/new date/);
    expect(testDriveStatusError("COMPLETED", "CANCELLED", {})).toMatch(/can't/);
  });

  it("detects overlapping slots for the same vehicle", () => {
    const t = (h: number, m = 0) => new Date(2026, 0, 1, h, m);
    expect(slotsOverlap(t(10), t(11), t(10, 30), t(11, 30))).toBe(true);
    expect(slotsOverlap(t(10), t(11), t(11), t(12))).toBe(false); // back-to-back is fine
  });
});

describe("customers", () => {
  it("normalises Indian mobiles to 10 digits", () => {
    expect(normalizeMobile("+91 98765-43210")).toBe("9876543210");
    expect(normalizeMobile("09876543210")).toBe("9876543210");
    expect(normalizeMobile("98765 43210")).toBe("9876543210");
  });
});

describe("routing", () => {
  const c = (over: Partial<RoutingCandidate>): RoutingCandidate => ({
    dealerId: "d", dealer: "D", isPrimary: false, routingPriority: 0, openLeads: 0, leadCapacity: null, authorizedModels: null, ...over,
  });

  it("skips dealers that are full or don't sell the model", () => {
    const full = c({ dealerId: "full", isPrimary: true, openLeads: 10, leadCapacity: 10 });
    const wrongModel = c({ dealerId: "wrong", authorizedModels: "Cargo" });
    const ok = c({ dealerId: "ok" });
    expect(pickDealer([full, wrongModel, ok], { model: "City" })?.dealerId).toBe("ok");
    expect(pickDealer([full, wrongModel], { model: "City" })).toBeNull();
  });

  it("prefers existing relationship, then primary, then priority, then load", () => {
    const a = c({ dealerId: "a", isPrimary: true });
    const b = c({ dealerId: "b", routingPriority: 5 });
    const d = c({ dealerId: "d2", openLeads: 1 });
    expect(pickDealer([a, b], { existingDealerId: "b" })?.dealerId).toBe("b");
    expect(pickDealer([a, b])?.dealerId).toBe("a");
    expect(pickDealer([b, d])?.dealerId).toBe("b");
    expect(pickDealer([c({ dealerId: "busy", openLeads: 9 }), c({ dealerId: "free", openLeads: 1 })])?.dealerId).toBe("free");
  });

  it("never re-offers a dealer that already declined", () => {
    const a = c({ dealerId: "a", isPrimary: true });
    const b = c({ dealerId: "b" });
    expect(pickDealer([a, b], { exclude: ["a"] })?.dealerId).toBe("b");
  });

  it("matches authorised models loosely", () => {
    expect(isAuthorizedFor(c({ authorizedModels: "City, Cargo" }), "E-Scooter City")).toBe(true);
    expect(isAuthorizedFor(c({ authorizedModels: "Cargo" }), "City")).toBe(false);
    expect(isAuthorizedFor(c({ authorizedModels: "" }), "Anything")).toBe(true);
  });
});

describe("fulfilment", () => {
  it("a failed PDI blocks; only a passed / signed-off PDI counts as done", () => {
    expect(pdiState("FAILED")).toBe("blocked");
    expect(pdiState("SIGNED_OFF")).toBe("done");
    expect(pdiState("PASSED")).toBe("done");
    expect(pdiState("IN_PROGRESS")).toBe("pending");
    expect(pdiState(null)).toBe("na");
  });
});
