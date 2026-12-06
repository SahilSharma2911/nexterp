import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PurchaseOverview as PurchaseOverviewData } from "@/lib/services/purchase-order";

function Metric({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  tone?: string;
}) {
  return (
    <div>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-3xl font-semibold tabular-nums", tone)}>{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
    </div>
  );
}

// 8-card Purchase Overview shown at the top of the Purchase Orders page.
export function PurchaseOverview({ data }: { data: PurchaseOverviewData }) {
  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle className="text-base">Purchase Overview</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
        <Metric
          label="Total Purchase Order Value"
          value={fmtMoney(data.totalValue)}
          sub="Total value of orders created"
        />
        <Metric
          label="Total Purchase Orders"
          value={String(data.totalCount)}
          sub="Orders created"
        />
        <Metric
          label="Received Purchase Value"
          value={fmtMoney(data.receivedValue)}
          sub="Value of accepted receipts"
          tone="text-emerald-600"
        />
        <Metric
          label="Pending Purchase Value"
          value={fmtMoney(data.pendingValue)}
          sub="Remaining order commitment"
          tone="text-amber-700"
        />
        <Metric
          label="Pending Approvals"
          value={String(data.pendingApprovals)}
          sub="Orders awaiting approval"
          tone={data.pendingApprovals > 0 ? "text-amber-700" : undefined}
        />
        <Metric
          label="Overdue Orders"
          value={String(data.overdue)}
          sub="Expected delivery date passed"
          tone={data.overdue > 0 ? "text-red-600" : undefined}
        />
        <Metric
          label="Partially Received Orders"
          value={String(data.partiallyReceived)}
          sub="Goods received, balance pending"
        />
        <Metric
          label="Completed Orders"
          value={String(data.completed)}
          sub="Receipt completed"
          tone="text-emerald-600"
        />
      </CardContent>
    </Card>
  );
}
