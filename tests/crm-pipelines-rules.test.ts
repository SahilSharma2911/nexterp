import { describe, expect, it } from "vitest";
import { SLA_HOURS, complaintStatusError, isOverdue, slaDue } from "@/lib/complaint-rules";
import { EVENT_KEYS, EVENT_TEMPLATES, renderTemplate, templateKey } from "@/lib/crm-templates";
import { fmtDuration, minutesToAssign, routingMode, testDriveFunnel } from "@/lib/crm-dashboards";

describe("complaint rules", () => {
  it("SLA comes from priority", () => {
    const t0 = new Date("2026-12-01T10:00:00Z");
    expect(slaDue("CRITICAL", t0).toISOString()).toBe("2026-12-02T10:00:00.000Z");
    expect(slaDue("LOW", t0).getTime() - t0.getTime()).toBe(SLA_HOURS.LOW * 3600_000);
    expect(slaDue("UNKNOWN", t0).getTime() - t0.getTime()).toBe(SLA_HOURS.MEDIUM * 3600_000);
  });

  it("overdue only while the complaint is live", () => {
    const past = new Date(Date.now() - 1000);
    expect(isOverdue({ status: "OPEN", dueAt: past })).toBe(true);
    expect(isOverdue({ status: "REOPENED", dueAt: past })).toBe(true);
    expect(isOverdue({ status: "RESOLVED", dueAt: past })).toBe(false);
    expect(isOverdue({ status: "OPEN", dueAt: null })).toBe(false);
  });

  it("status flow, resolution, close permission and reopen reason", () => {
    const ok = { canClose: true };
    expect(complaintStatusError("OPEN", "IN_PROGRESS", ok)).toBeNull();
    expect(complaintStatusError("OPEN", "RESOLVED", ok)).toMatch(/how the ticket was resolved/);
    expect(complaintStatusError("OPEN", "RESOLVED", { ...ok, resolution: "Port replaced" })).toBeNull();
    expect(complaintStatusError("OPEN", "CLOSED", ok)).toMatch(/can't move/);
    expect(complaintStatusError("RESOLVED", "CLOSED", { canClose: false })).toMatch(/dealer owner/);
    expect(complaintStatusError("RESOLVED", "CLOSED", ok)).toBeNull();
    expect(complaintStatusError("CLOSED", "REOPENED", ok)).toMatch(/reason/);
    expect(complaintStatusError("CLOSED", "REOPENED", { ...ok, reason: "Issue back" })).toBeNull();
    expect(complaintStatusError("CLOSED", "IN_PROGRESS", ok)).toMatch(/can't move/);
    expect(complaintStatusError("OPEN", "BOGUS", ok)).toMatch(/valid/);
  });
});

describe("message templates", () => {
  it("fills placeholders and drops unknown ones", () => {
    expect(renderTemplate("Hi {{name}}, booking {{ref}}{{missing}}.", { name: "Asha", ref: "BKG-1" })).toBe("Hi Asha, booking BKG-1.");
    expect(renderTemplate("Hi {{ name }}", { name: "Ravi" })).toBe("Hi Ravi");
  });

  it("every event template only uses its declared placeholders", () => {
    for (const k of EVENT_KEYS) {
      const used = [...EVENT_TEMPLATES[k].body.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
      for (const u of used) expect(EVENT_TEMPLATES[k].vars).toContain(u);
    }
  });

  it("custom template keys are stable slugs", () => {
    expect(templateKey("Festive Offer — Diwali!")).toBe("custom-festive-offer-diwali");
  });
});

describe("routing & test-drive dashboards", () => {
  const at = (m: number) => new Date(Date.UTC(2026, 11, 1, 10, m));
  const lead = { id: "L1", createdAt: at(0), dealerId: "D1" };

  it("routing mode follows the latest dealer assignment", () => {
    expect(routingMode({ ...lead, dealerId: null }, [])).toBe("UNASSIGNED");
    expect(routingMode(lead, [{ leadId: "L1", type: "AUTO", toDealerId: "D1", at: at(5), response: null, respondedAt: null }])).toBe("AUTO");
    expect(routingMode(lead, [
      { leadId: "L1", type: "AUTO", toDealerId: "D2", at: at(5), response: "REJECTED", respondedAt: at(9) },
      { leadId: "L1", type: "REASSIGN", toDealerId: "D1", at: at(20), response: null, respondedAt: null },
    ])).toBe("MANUAL");
  });

  it("assignment time is capture → first dealer", () => {
    expect(minutesToAssign(lead, [
      { leadId: "L1", type: "UNASSIGNED", toDealerId: null, at: at(1), response: null, respondedAt: null },
      { leadId: "L1", type: "MANUAL", toDealerId: "D1", at: at(35), response: null, respondedAt: null },
    ])).toBe(35);
    expect(minutesToAssign(lead, [])).toBeNull();
    expect(fmtDuration(155)).toBe("02:35");
    expect(fmtDuration(1500)).toBe("1d 01:00");
    expect(fmtDuration(null)).toBe("—");
    expect(fmtDuration(0.4)).toBe("Under 1 min");
  });

  it("test-drive funnel: scheduled → completed → interested → booked", () => {
    const d = (status: string, extra: Partial<Parameters<typeof testDriveFunnel>[0][number]> = {}) => ({
      status, satisfaction: null, scheduledAt: at(0), leadTemperature: null, leadBookingAt: null, ...extra,
    });
    const f = testDriveFunnel([
      d("SCHEDULED"), d("CANCELLED"), d("NO_SHOW"),
      d("COMPLETED", { satisfaction: 2 }),
      d("COMPLETED", { satisfaction: 5 }),
      d("COMPLETED", { leadTemperature: "HOT", leadBookingAt: at(60) }),
    ]);
    expect(f).toMatchObject({ scheduled: 5, completed: 3, interested: 2, booked: 1, noShow: 1 });
    expect(f.conversionRate).toBe(33.3);
    expect(testDriveFunnel([]).conversionRate).toBe(0);
  });
});

describe("support ticket rules", () => {
  it("stage follows the most specific thing the ticket is about", async () => {
    const { deriveStage } = await import("@/lib/complaint-rules");
    expect(deriveStage({ hasJobCard: true, booking: { status: "CONFIRMED" } })).toBe("SERVICE");
    expect(deriveStage({ booking: { status: "COMPLETED" } })).toBe("POST_DELIVERY");
    expect(deriveStage({ booking: { status: "CONFIRMED", readyForHandover: true } })).toBe("DELIVERY");
    expect(deriveStage({ booking: { status: "CONFIRMED" } })).toBe("BOOKING");
    expect(deriveStage({ customerHasDelivery: true, customerHasBooking: true })).toBe("POST_DELIVERY");
    expect(deriveStage({ customerHasBooking: true })).toBe("BOOKING");
    expect(deriveStage({})).toBe("PRE_SALE");
  });

  it("waiting needs a reason, never counts as overdue, and resuming pushes the due date out", async () => {
    const { complaintStatusError: err, isOverdue: od, resumeDue, isFirstResponseOverdue } = await import("@/lib/complaint-rules");
    expect(err("IN_PROGRESS", "WAITING_CUSTOMER", { canClose: true })).toMatch(/waiting for/);
    expect(err("IN_PROGRESS", "WAITING_CUSTOMER", { canClose: true, waitingOn: "Photo" })).toBeNull();
    expect(err("WAITING_CUSTOMER", "CLOSED", { canClose: true })).toMatch(/can't move/);
    expect(err("RESOLVED", "CLOSED", { canClose: true, rating: 0 })).toMatch(/1 to 5/);
    const past = new Date(Date.now() - 1000);
    expect(od({ status: "WAITING_INTERNAL", dueAt: past })).toBe(false);
    const due = new Date("2026-12-01T10:00:00Z"), paused = new Date("2026-12-01T08:00:00Z"), now = new Date("2026-12-01T12:00:00Z");
    expect(resumeDue(due, paused, now)!.toISOString()).toBe("2026-12-01T14:00:00.000Z");
    expect(isFirstResponseOverdue({ status: "OPEN", firstResponseAt: null, firstResponseDueAt: past })).toBe(true);
    expect(isFirstResponseOverdue({ status: "OPEN", firstResponseAt: past, firstResponseDueAt: past })).toBe(false);
  });

  it("every customer topic maps to a valid category for its stage", async () => {
    const { CUSTOMER_TOPICS, STAGE_CATEGORIES, COMPLAINT_CATEGORIES } = await import("@/lib/complaint-rules");
    for (const t of CUSTOMER_TOPICS) {
      expect(COMPLAINT_CATEGORIES).toContain(t.category);
      if (t.stage) expect(STAGE_CATEGORIES[t.stage as keyof typeof STAGE_CATEGORIES]).toContain(t.category);
    }
  });
});
