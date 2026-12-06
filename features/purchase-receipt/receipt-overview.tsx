import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney, fmtQty } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ReceiptOverview as ReceiptOverviewData } from "@/lib/services/purchase-receipt";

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

// "Goods Receiving & Inventory Control Centre" — the KPI header on the Purchase
// Receipt page. Answers: what physically arrived, how much was accepted (and so
// available for production), how much was rejected / held for inspection, and
// how well the received material is traceable by batch / serial.
export function ReceiptOverview({ data }: { data: ReceiptOverviewData }) {
  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle className="text-base">Goods Receiving &amp; Inventory Control</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          label="Received Value"
          value={fmtMoney(data.receivedValue)}
          sub={`${data.receiptCount} posted${
            data.draftCount > 0 ? ` · ${data.draftCount} draft` : ""
          }`}
        />
        <Metric
          label="Accepted (available)"
          value={fmtQty(data.acceptedQty)}
          sub="Stocked & available for production"
          tone="text-emerald-600"
        />
        <Metric
          label="Rejected"
          value={fmtQty(data.rejectedQty)}
          sub="Failed QC — not stocked"
          tone={data.rejectedQty > 0 ? "text-red-600" : undefined}
        />
        <Metric
          label="Awaiting Inspection"
          value={fmtQty(data.quarantineQty)}
          sub="Held in quarantine — unavailable"
          tone={data.quarantineQty > 0 ? "text-amber-700" : undefined}
        />
        <Metric
          label="Damaged"
          value={fmtQty(data.damagedQty)}
          sub="Reported damaged on arrival"
          tone={data.damagedQty > 0 ? "text-amber-700" : undefined}
        />
        <Metric
          label="Rejection Rate"
          value={data.rejectionRate == null ? "—" : `${data.rejectionRate}%`}
          sub="Rejected ÷ inspected qty"
          tone={
            data.rejectionRate != null && data.rejectionRate > 5
              ? "text-red-600"
              : undefined
          }
        />
        <Metric
          label="Traceability"
          value={data.traceabilityPct == null ? "—" : `${data.traceabilityPct}%`}
          sub="Batch / serial captured on tracked items"
          tone={
            data.traceabilityPct != null && data.traceabilityPct < 100
              ? "text-amber-700"
              : "text-emerald-600"
          }
        />
      </CardContent>
    </Card>
  );
}
