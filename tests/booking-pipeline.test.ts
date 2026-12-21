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

  it("a rejected KYC or loan, or a failed PDI, blocks handover", () => {
    expect(state({ ...ready, kycStatus: "REJECTED" }, "READY")).toBe("blocked");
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

  it("KYC: submit needs ID type, number and proof; only managers verify", () => {
    const sub = { kycStatus: "SUBMITTED", idType: "AADHAAR", idNumber: "123412341234", hasIdDoc: true, hasMaskedId: false };
    expect(kycError("PENDING", sub, false)).toBeNull();
    expect(kycError("PENDING", { ...sub, hasIdDoc: false }, false)).toMatch(/ID proof/);
    expect(kycError("PENDING", { ...sub, idNumber: "" }, false)).toMatch(/ID number/);
    expect(kycError("PENDING", { ...sub, idType: null }, false)).toMatch(/ID type/);
    const verify = { kycStatus: "VERIFIED", hasIdDoc: true, hasMaskedId: true };
    expect(kycError("SUBMITTED", verify, false)).toMatch(/dealer owner/);
    expect(kycError("SUBMITTED", verify, true)).toBeNull();
    expect(kycError("PENDING", verify, true)).toMatch(/Submit the KYC first/);
    expect(kycError("SUBMITTED", { kycStatus: "REJECTED", hasIdDoc: true, hasMaskedId: true }, true)).toMatch(/reason/);
    expect(kycError("VERIFIED", { kycStatus: "PENDING", hasIdDoc: true, hasMaskedId: true }, true)).toMatch(/after a rejection/);
    expect(kycError("PENDING", { kycStatus: "BOGUS", hasIdDoc: true, hasMaskedId: true }, true)).toMatch(/valid/);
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
