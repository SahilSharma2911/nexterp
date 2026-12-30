import { describe, expect, it } from "vitest";
import {
  HANDOVER_ITEMS, currentStage, financeError, insuranceError, kycError, maskId, pipelineStages,
  readinessGaps, registrationError, subsidyError, type PipelineInput,
} from "@/lib/booking-pipeline";

const allTicked = Object.fromEntries(HANDOVER_ITEMS.map((i) => [i.key, true]));
const base: PipelineInput = {
  status: "CONFIRMED", paymentStatus: "Token received", kycStatus: "PENDING", paymentMode: "CASH",
  financeStatus: "NOT_REQUIRED", insuranceStatus: "PENDING", registrationStatus: "NOT_STARTED",
  hasVehicle: false, vin: null, pdiStatus: null, delivered: false, checklist: null,
};
const ready: PipelineInput = {
  ...base, kycStatus: "VERIFIED", insuranceStatus: "ISSUED", registrationStatus: "APPLIED",
  hasVehicle: true, vin: "VIN1", pdiStatus: "PASSED", checklist: allTicked,
};
const state = (b: PipelineInput, key: string) => pipelineStages(b).find((s) => s.key === key)!.state;

describe("booking pipeline — stages", () => {
  it("has eight stages in order", () => {
    expect(pipelineStages(base).map((s) => s.key)).toEqual(
      ["CONFIRMED", "KYC", "FINANCE", "INSURANCE", "REGISTRATION", "PDI", "READY", "DELIVERED"],
    );
  });

  it("a cash purchase skips the finance stage", () => {
    expect(state(base, "FINANCE")).toBe("na");
    expect(state({ ...base, paymentMode: "FINANCE", financeStatus: "APPLIED" }, "FINANCE")).toBe("pending");
    expect(state({ ...base, paymentMode: "FINANCE", financeStatus: "DISBURSED" }, "FINANCE")).toBe("done");
  });

  it("a rejected loan or a failed PDI blocks handover; KYC not done keeps it pending", () => {
    expect(state({ ...ready, kycStatus: "PENDING" }, "READY")).toBe("pending");
    expect(state({ ...ready, paymentMode: "FINANCE", financeStatus: "REJECTED" }, "READY")).toBe("blocked");
    expect(state({ ...ready, pdiStatus: "FAILED" }, "READY")).toBe("blocked");
  });

  it("is ready for handover only when every step is done", () => {
    expect(state(ready, "READY")).toBe("done");
    expect(readinessGaps(ready)).toEqual([]);
    expect(readinessGaps({ ...ready, checklist: { keys: true } })).toEqual(["handover checklist"]);
    expect(readinessGaps({ ...ready, registrationStatus: "NOT_STARTED" })).toEqual(["RTO application"]);
    expect(readinessGaps({ ...ready, status: "INITIATED" })).toContain("booking confirmation");
    expect(readinessGaps(base)).toEqual(["KYC", "insurance", "RTO application", "vehicle", "handover checklist"]);
  });

  it("registration applied is enough for handover; registered completes the stage", () => {
    expect(state(ready, "REGISTRATION")).toBe("pending");
    expect(state({ ...ready, registrationStatus: "REGISTERED" }, "REGISTRATION")).toBe("done");
  });

  it("a delivered vehicle completes handover and delivery", () => {
    const d = { ...base, hasVehicle: true, pdiStatus: "PASSED", delivered: true };
    expect(state(d, "READY")).toBe("done");
    expect(state(d, "DELIVERED")).toBe("done");
  });

  it("a cancelled booking has no live stages", () => {
    expect(pipelineStages({ ...ready, status: "CANCELLED" }).every((s) => s.state === "na")).toBe(true);
  });

  it("current stage is the first one not done", () => {
    expect(currentStage(pipelineStages(base)).key).toBe("KYC");
    expect(currentStage(pipelineStages({ ...base, status: "INITIATED" })).key).toBe("CONFIRMED");
    expect(currentStage(pipelineStages(ready)).key).toBe("REGISTRATION");
  });
});

describe("booking pipeline — section rules", () => {
  it("masks ID numbers to the last 4 characters", () => {
    expect(maskId("1234 5678 9012")).toBe("XXXX9012");
    expect(maskId("abcde1234f")).toBe("XXXX234F");
    expect(() => maskId("12")).toThrow();
  });

  it("KYC: the dealer completes it with ID details + ID and address proof; only managers reopen", () => {
    const done = { kycStatus: "VERIFIED", idType: "AADHAAR", idNumber: "123412341234", hasIdDoc: true, hasAddressDoc: true, hasMaskedId: false };
    expect(kycError("PENDING", done, false)).toBeNull(); // a salesperson can complete it
    expect(kycError("PENDING", { ...done, hasIdDoc: false }, false)).toMatch(/ID proof/);
    expect(kycError("PENDING", { ...done, hasAddressDoc: false }, false)).toMatch(/address proof/);
    expect(kycError("PENDING", { ...done, idNumber: "" }, false)).toMatch(/ID number/);
    expect(kycError("PENDING", { ...done, idType: null }, false)).toMatch(/ID type/);
    expect(kycError("SUBMITTED", done, false)).toBeNull(); // old-flow bookings can be completed too
    const reopen = { kycStatus: "PENDING", hasIdDoc: true, hasAddressDoc: true, hasMaskedId: true };
    expect(kycError("VERIFIED", reopen, false)).toMatch(/owner/);
    expect(kycError("VERIFIED", reopen, true)).toMatch(/reason/);
    expect(kycError("VERIFIED", { ...reopen, remarks: "Wrong address proof" }, true)).toBeNull();
    expect(kycError("PENDING", { ...reopen, kycStatus: "SUBMITTED" }, true)).toMatch(/no separate verification/);
  });

  it("finance: cash needs nothing; a loan needs a financier, amount and rejection reason", () => {
    expect(financeError({ paymentMode: "CASH", financeStatus: "NOT_REQUIRED" })).toBeNull();
    expect(financeError({ paymentMode: "CASH", financeStatus: "APPLIED" })).toMatch(/cash/);
    expect(financeError({ paymentMode: "FINANCE", financeStatus: "APPLIED" })).toMatch(/financier/);
    expect(financeError({ paymentMode: "FINANCE", financeStatus: "APPLIED", financier: "HDFC" })).toBeNull();
    expect(financeError({ paymentMode: "FINANCE", financeStatus: "APPROVED", financier: "HDFC" })).toMatch(/loan amount/);
    expect(financeError({ paymentMode: "FINANCE", financeStatus: "APPROVED", financier: "HDFC", loanAmount: 90000 })).toBeNull();
    expect(financeError({ paymentMode: "FINANCE", financeStatus: "REJECTED", financier: "HDFC" })).toMatch(/reason/);
    expect(financeError({ paymentMode: "FINANCE", financeStatus: "NOT_REQUIRED", financier: "HDFC" })).toMatch(/status/);
  });

  it("insurance, registration and subsidy need their reference numbers", () => {
    expect(insuranceError({ insuranceStatus: "ISSUED", insurer: "ICICI" })).toMatch(/policy/);
    expect(insuranceError({ insuranceStatus: "ISSUED", insurer: "ICICI", policyNo: "P1" })).toBeNull();
    expect(registrationError({ registrationStatus: "APPLIED" })).toMatch(/application/);
    expect(registrationError({ registrationStatus: "REGISTERED", rtoApplicationNo: "A1" })).toMatch(/registration number/);
    expect(registrationError({ registrationStatus: "REGISTERED", registrationNo: "MH12AB1" })).toBeNull();
    expect(subsidyError({ subsidyApplicable: false, subsidyStatus: "NOT_APPLICABLE" })).toBeNull();
    expect(subsidyError({ subsidyApplicable: false, subsidyStatus: "PENDING" })).toMatch(/eligible/);
    expect(subsidyError({ subsidyApplicable: true, subsidyStatus: "PENDING" })).toMatch(/scheme/);
    expect(subsidyError({ subsidyApplicable: true, subsidyStatus: "APPROVED", subsidyScheme: "PM E-DRIVE" })).toMatch(/amount/);
    expect(subsidyError({ subsidyApplicable: true, subsidyStatus: "APPROVED", subsidyScheme: "PM E-DRIVE", subsidyAmount: 5000 })).toBeNull();
  });
});
