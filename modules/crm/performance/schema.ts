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
  converted: number;
  lost: number;
  open: number;
  conversionPct: number;
  testDrives: number;
  bookings: number;
  overdueFollowUps: number;
  target: { leads: number; testDrives: number; bookings: number; deliveries: number } | null;
};
export type CrmPerformance = {
  period: string;
  totals: { leads: number; converted: number; conversionPct: number; bookings: number; testDrives: number; activeDealers: number };
  dealers: DealerPerfRow[];
};
