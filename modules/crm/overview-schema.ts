export type CrmOverview = {
  days: number;
  level: "central" | "region" | "dealer" | "sales";
  kpis: {
    leads: number; hot: number; lost: number; testDrives: number; booked: number; delivered: number;
    conversionPct: number; openComplaints: number; complaintsOverdue: number; attentionTotal: number;
  };
  journey: { key: string; label: string; count: number; pct: number }[];
  pipeline: {
    stages: { key: string; label: string; count: number }[];
    kpis: { total: number; confirmed: number; inProgress: number; readyForDelivery: number; delivered: number };
  };
  attention: { key: string; label: string; count: number; href: string; tone: "warning" | "negative" | "positive" }[];
  today: {
    testDrives: { id: string; leadId: string | null; customer: string; model: string; dealer: string | null; at: string }[];
    followUps: { id: string; leadId: string; customer: string; type: string | null; at: string; overdue: boolean }[];
  };
  sources: { name: string; value: number }[];
  dealers: {
    id: string; name: string; city: string | null; state: string | null;
    leads: number; booked: number; delivered: number; conversionPct: number;
  }[];
  activity: { kind: "lead" | "booking" | "complaint"; at: string; href: string; who: string; text: string }[];
};
