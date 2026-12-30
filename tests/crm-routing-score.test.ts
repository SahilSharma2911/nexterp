import { describe, expect, it } from "vitest";
import { routingReason, scoreDealers, type RoutingCandidate } from "@/lib/crm-rules";

// Score-based routing: when several dealers serve a PIN, each is scored out
// of 100 and the highest wins (the worked example in the routing doc).

const c = (over: Partial<RoutingCandidate>): RoutingCandidate => ({
  dealerId: "d", dealer: "D", isPrimary: false, routingPriority: 0, openLeads: 0, leadCapacity: null, authorizedModels: null, ...over,
});

describe("score-based routing", () => {
  const a = c({ dealerId: "a", dealer: "Dealer A", isPrimary: true, openLeads: 40, leadCapacity: 50, conversion: 0.2, avgAcceptHours: 12, recentPinLeads: 30 });
  const b = c({ dealerId: "b", dealer: "Dealer B", openLeads: 10, leadCapacity: 40, conversion: 0.25, avgAcceptHours: 3, recentPinLeads: 8 });
  const n = c({ dealerId: "c", dealer: "Dealer C", openLeads: 2, leadCapacity: 30, recentPinLeads: 2 });

  it("matches the worked example: B 72, C 65, A 43 and over the fair-share cap", () => {
    const r = scoreDealers([a, b, n]);
    expect(r.map((x) => [x.candidate.dealerId, x.score, x.overCap])).toEqual([["b", 72, false], ["c", 65, false], ["a", 43, true]]);
    expect(routingReason(r)).toMatch(/^Scored 72\/100 .* next: Dealer C 65, Dealer A 43 \(over fair share\)$/);
  });

  it("a dealer over its fair share still gets the lead when no one else can", () => {
    expect(scoreDealers([a, c({ dealerId: "full", openLeads: 5, leadCapacity: 5 })])[0].candidate.dealerId).toBe("a");
  });

  it("the cap needs enough leads in the window to apply", () => {
    const few = scoreDealers([c({ dealerId: "x", recentPinLeads: 3 }), c({ dealerId: "y", recentPinLeads: 0 })]);
    expect(few.every((r) => !r.overCap)).toBe(true);
  });

  it("skips full, wrong-model and declined dealers; equal scores go to the one that waited longest", () => {
    const old = c({ dealerId: "old", lastLeadAt: new Date("2026-12-01") });
    const recent = c({ dealerId: "recent", lastLeadAt: new Date("2026-12-30") });
    const never = c({ dealerId: "never" });
    expect(scoreDealers([recent, old]).map((r) => r.candidate.dealerId)).toEqual(["old", "recent"]);
    expect(scoreDealers([recent, never])[0].candidate.dealerId).toBe("never");
    const ranked = scoreDealers([c({ dealerId: "full", openLeads: 3, leadCapacity: 3 }), c({ dealerId: "cargo", authorizedModels: "Cargo" }), never, old], { model: "City", exclude: ["old"] });
    expect(ranked.map((r) => r.candidate.dealerId)).toEqual(["never"]);
  });

  it("weights change the outcome", () => {
    const fast = c({ dealerId: "fast", avgAcceptHours: 1, conversion: 0.05 });
    const closer = c({ dealerId: "closer", avgAcceptHours: 20, conversion: 0.3 });
    expect(scoreDealers([fast, closer], { weights: { capacity: 0, conversion: 0, speed: 100, fairShare: 0, primary: 0 } })[0].candidate.dealerId).toBe("fast");
    expect(scoreDealers([fast, closer], { weights: { capacity: 0, conversion: 100, speed: 0, fairShare: 0, primary: 0 } })[0].candidate.dealerId).toBe("closer");
  });
});
