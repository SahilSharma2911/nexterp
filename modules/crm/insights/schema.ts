// Network (Seeka central) and dealer analytics — response shapes shared by the
// service and the screens.

export type InsightFilters = {
  from?: string; // YYYY-MM-DD
  to?: string;
  regionId?: string;
  dealerId?: string;
  source?: string;
  model?: string;
  salespersonId?: string;
};

export type FunnelStep = { key: string; label: string; count: number; pct: number };
export type Conv = { leads: number; converted: number; conversionPct: number };
export type TargetMark = { status: string; pct: number | null };

/** One point of a trend chart (a day, week or month — see `seriesUnit`). */
export type SeriesPoint = { key: string; label: string; leads: number; testDrives?: number; bookings: number; deliveries: number };
/** The same headline numbers for the window of equal length just before the picked dates. */
export type PreviousTotals = { leads: number; converted: number; conversionPct: number; testDrivesDone?: number; bookings: number; deliveries: number };

export type DealerRank = {
  dealerId: string;
  dealer: string;
  region: string | null;
  leads: number;
  seeka: Conv;
  own: Conv;
  accepted: number;
  rejected: number;
  avgResponseHours: number | null;
  converted: number;
  conversionPct: number;
  bookings: number;
  deliveries: number;
  openTickets: number;
  ticketsPastSla: number;
  avgRating: number | null;
  loansRejected: number;
  deliveryDelays: number;
  target: TargetMark | null; // this month
};

export type NetworkAnalytics = {
  totals: {
    leads: number; seeka: Conv; own: Conv; converted: number; conversionPct: number;
    bookings: number; deliveries: number; avgResponseHours: number | null;
    openTickets: number; ticketsPastSla: number; loansRejected: number; deliveryDelays: number;
    dealersOnTarget: number; dealersWithTarget: number;
  };
  funnel: FunnelStep[];
  trend: { month: string; leads: number; bookings: number; deliveries: number }[];
  /** Trend across the picked dates (last six months when none are picked). */
  series: SeriesPoint[];
  seriesUnit: "day" | "week" | "month";
  /** Null when no start date is picked (nothing to compare with). */
  previous: PreviousTotals | null;
  dealers: DealerRank[];
  byRegion: { name: string; leads: number; converted: number; conversionPct: number }[];
  byCity: { name: string; leads: number; converted: number; conversionPct: number }[];
  bySource: { source: string; leads: number; converted: number; conversionPct: number }[];
  options: { dealers: { id: string; name: string }[]; regions: { id: string; name: string }[]; sources: string[]; models: string[] };
};

export type TargetMonth = {
  period: string; // YYYY-MM
  label: string; // "Dec 26"
  actual: { leads: number; testDrives: number; bookings: number; deliveries: number };
  target: { leads: number; testDrives: number; bookings: number; deliveries: number } | null;
  status: string;
  pct: number | null;
};

export type SalespersonRow = {
  id: string | null; // null = leads with no salesperson yet
  name: string;
  leads: number;
  contacted: number;
  followUpsDone: number;
  overdueFollowUps: number;
  testDrives: number;
  bookings: number;
  converted: number;
  conversionPct: number;
};

export type DealerAnalytics = {
  dealer: { id: string; name: string } | null;
  totals: {
    leads: number; converted: number; conversionPct: number; testDrivesDone: number; bookings: number; deliveries: number;
    tdToBookingPct: number; overdueFollowUps: number; openTickets: number; ticketsPastSla: number; avgRating: number | null;
  };
  funnel: FunnelStep[];
  series: SeriesPoint[];
  seriesUnit: "day" | "week" | "month";
  previous: PreviousTotals | null;
  targets: TargetMonth[];
  salespeople: SalespersonRow[];
  bySource: { source: string; leads: number; converted: number; conversionPct: number }[];
  bookingsByStage: { key: string; label: string; count: number }[];
  tickets: { open: number; pastSla: number; waiting: number; resolved: number; avgRating: number | null; byStage: { stage: string; label: string; count: number }[] };
  options: { dealers: { id: string; name: string }[]; salespeople: { id: string; name: string }[]; sources: string[]; models: string[] };
};
