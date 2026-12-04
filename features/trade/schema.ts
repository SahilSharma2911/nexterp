export type TradeKpis = {
  suppliersTotal: number;
  suppliersApproved: number;
  customersTotal: number;
  customersApproved: number;
  monthPurchases: number;
  monthSales: number;
  openPoCount: number;
  openPoValue: number;
  openSoCount: number;
  openSoValue: number;
  payables: number;
  receivables: number;
  pendingApprovals: number;
};

export type StatusBreakdown = {
  draft: number;
  pending: number;
  toFulfill: number;
  completed: number;
};

export type SupplierSummaryRow = {
  id: string;
  code: string | null;
  name: string;
  approvalStatus: string;
  orders: number;
  openOrders: number;
  purchaseValue: number;
  onTimePct: number | null;
  rejectionRate: number | null;
  lastOrderAt: string | null;
};

export type CustomerSummaryRow = {
  id: string;
  code: string | null;
  name: string;
  approvalStatus: string;
  orders: number;
  openOrders: number;
  salesValue: number;
  outstanding: number;
  creditLimit: number | null;
  creditUsedPct: number | null;
  lastOrderAt: string | null;
};

export type TradeAnalytics = {
  kpis: TradeKpis;
  approvalQueue: {
    purchaseOrders: number;
    salesOrders: number;
    suppliers: number;
    customers: number;
  };
  poStatus: StatusBreakdown;
  soStatus: StatusBreakdown;
  monthlyTrend: { month: string; purchases: number; sales: number }[];
  topSuppliers: { name: string; value: number }[];
  topCustomers: { name: string; value: number }[];
  supplierSummary: SupplierSummaryRow[];
  customerSummary: CustomerSummaryRow[];
};
