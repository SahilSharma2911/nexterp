export type RoutingDashboard = {
  days: number;
  kpis: {
    total: number; auto: number; manual: number; unassigned: number;
    autoPct: number; manualPct: number; unassignedPct: number;
    avgAssignMinutes: number | null; avgAssign: string;
    accepted: number; rejected: number; timedOut: number; avgResponse: string;
  };
  regions: { name: string; count: number }[];
  dealers: { id: string; name: string; city: string | null; state: string | null; count: number }[];
  criteria: { title: string; text: string }[];
  recent: {
    id: string; leadId: string; lead: string; customer: string; model: string | null; type: string;
    dealer: string | null; by: string | null; response: string | null; reason: string | null; at: string;
  }[];
};

export type TestDriveDashboard = {
  days: number;
  kpis: {
    scheduled: number; completed: number; completedPct: number; followUpsDue: number;
    messagesSent: number; messagesTotal: number; booked: number; conversionRate: number;
  };
  funnel: { label: string; count: number; pct: number }[];
  /** Test drives per dealer city — today (IST) and over the selected period. */
  byCity: { city: string; today: number; period: number }[];
  upcoming: { id: string; leadId: string | null; customerId: string; customer: string; model: string; dealer: string | null; at: string; status: string }[];
  followUps: { id: string; leadId: string; customerId: string; customer: string; type: string | null; at: string; overdue: boolean }[];
  recentComms: { id: string; customer: string; channel: string; body: string; status: string; at: string; leadId: string | null; customerId: string | null }[];
};
