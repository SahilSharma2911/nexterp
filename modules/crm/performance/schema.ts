import { z } from "zod";

export const targetSchema = z.object({
  dealerId: z.string().min(1),
  period: z.string().regex(/^\d{4}-\d{2}$/, "Use YYYY-MM"),
  leads: z.number().int().min(0),
  testDrives: z.number().int().min(0),
  bookings: z.number().int().min(0),
  deliveries: z.number().int().min(0),
});
export type TargetValues = z.infer<typeof targetSchema>;

export const salesManagerSchema = z.object({
  dealerId: z.string().uuid(),
  userId: z.string().uuid().nullable(),
});

export type DealerPerfRow = {
  dealerId: string;
  dealer: string;
  partyType: string; // DEALER / DISTRIBUTOR
  salesManager: { id: string; name: string } | null;
  leads: number;
  accepted: number;
  rejected: number; // rejected or timed out
  avgResponseHours: number | null; // routed → accepted / rejected
  contacted: number;
  converted: number;
  lost: number;
  open: number;
  conversionPct: number;
  /** Leads Seeka brought in (website, ads, central team) vs the dealership's own walk-ins / calls. */
  seeka: { leads: number; converted: number; conversionPct: number };
  own: { leads: number; converted: number; conversionPct: number };
  testDrives: number;
  testDrivesCompleted: number;
  quotationsShared: number;
  bookings: number;
  deliveries: number;
  followUpsCompleted: number;
  overdueFollowUps: number;
  target: { leads: number; testDrives: number; bookings: number; deliveries: number } | null;
  /** How far along the month's target the dealer is. */
  progress: { status: "ACHIEVED" | "ON_TRACK" | "BEHIND" | "MISSED" | "NO_TARGET"; pct: number | null };
};
export type CrmPerformance = {
  period: string;
  /** Central, or a Seeka sales manager (for the dealers they look after). */
  canSetTargets: boolean;
  /** Only central decides which Seeka sales manager looks after which dealer. */
  canAssignManagers: boolean;
  /** Central only: sales managers that can be put on a dealer. */
  salesManagers: { id: string; name: string }[];
  targetSummary: { withTarget: number; achieved: number; onTrack: number; behind: number };
  totals: {
    seeka: { leads: number; converted: number; conversionPct: number };
    own: { leads: number; converted: number; conversionPct: number };
    leads: number; converted: number; conversionPct: number; bookings: number; testDrives: number; deliveries: number; activeDealers: number };
  /** The month before, for "vs last month" on the headline numbers. */
  previous: { leads: number; converted: number; conversionPct: number; testDrives: number; bookings: number; deliveries: number };
  /** Day by day through the month. */
  daily: { key: string; label: string; leads: number; bookings: number; deliveries: number }[];
  dealers: DealerPerfRow[];
};
