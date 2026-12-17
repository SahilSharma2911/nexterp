import { describe, expect, it } from "vitest";
import { dealerTransitionError } from "@/lib/dealer-lifecycle";

// Dealer onboarding rules (PRD §4.2) — pure, no DB.

const admin = { isAdmin: true, docTypes: ["GST_CERTIFICATE", "AGREEMENT"] };

describe("dealer lifecycle", () => {
  it("follows Draft → Submitted → Under review → Approved → Active", () => {
    expect(dealerTransitionError("DRAFT", "SUBMITTED", admin)).toBeNull();
    expect(dealerTransitionError("SUBMITTED", "UNDER_REVIEW", admin)).toBeNull();
    expect(dealerTransitionError("UNDER_REVIEW", "APPROVED", admin)).toBeNull();
    expect(dealerTransitionError("APPROVED", "ACTIVE", admin)).toBeNull();
  });

  it("can't skip steps or come back from termination", () => {
    expect(dealerTransitionError("SUBMITTED", "ACTIVE", admin)).toMatch(/can't/);
    expect(dealerTransitionError("TERMINATED", "ACTIVE", admin)).toMatch(/can't/);
  });

  it("approval needs the GST certificate and the dealer agreement", () => {
    expect(dealerTransitionError("UNDER_REVIEW", "APPROVED", { isAdmin: true, docTypes: ["GST_CERTIFICATE"] })).toMatch(/Dealer agreement/);
  });

  it("only admins approve / activate / suspend; reasons are required", () => {
    expect(dealerTransitionError("UNDER_REVIEW", "APPROVED", { ...admin, isAdmin: false })).toMatch(/admin/);
    expect(dealerTransitionError("ACTIVE", "SUSPENDED", admin)).toMatch(/reason/);
    expect(dealerTransitionError("ACTIVE", "SUSPENDED", { ...admin, reason: "Pending dues" })).toBeNull();
    expect(dealerTransitionError("UNDER_REVIEW", "DRAFT", { ...admin, isAdmin: false })).toMatch(/reason/);
    expect(dealerTransitionError("UNDER_REVIEW", "DRAFT", { ...admin, isAdmin: false, reason: "PAN missing" })).toBeNull();
  });
});
