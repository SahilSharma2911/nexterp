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

export type DealerPerfRow = {
  dealerId: string;
  dealer: string;
  leads: number;
  accepted: number;
  rejected: number; // rejected or timed out
  avgResponseHours: number | null; // routed → accepted / rejected
  contacted: number;
  converted: number;
  lost: number;
  open: number;
  conversionPct: number;
  testDrives: number;
  testDrivesCompleted: number;
  quotationsShared: number;
  bookings: number;
  deliveries: number;
  followUpsCompleted: number;
  overdueFollowUps: number;
  target: { leads: number; testDrives: number; bookings: number; deliveries: number } | null;
};
export type CrmPerformance = {
  period: string;
  canSetTargets: boolean;
  totals: { leads: number; converted: number; conversionPct: number; bookings: number; testDrives: number; deliveries: number; activeDealers: number };
  dealers: DealerPerfRow[];
};
