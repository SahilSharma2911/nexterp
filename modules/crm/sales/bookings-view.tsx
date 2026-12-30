"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarCheck, CircleCheckBig, ClipboardList, PackageCheck, Truck, Eye, UserRound, LifeBuoy } from "lucide-react";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { fmtMoney, fmtDateTime } from "@/lib/format";
import { BOOKING_STATUSES, BK_STATUS_LABELS } from "./schema";
import type { PipelineSummary } from "@/modules/crm/fulfilment/schema";
import { CategoryBarChart } from "@/components/analytics/category-bar-chart";
import { VehicleThumb } from "@/components/vehicle-art";
import { InitialsAvatar, StagePipeline, RowActions, openRow } from "@/modules/crm/ui";

const STAGE_TONE: Record<string, string> = {
  done: "border-emerald-200 bg-emerald-50 text-emerald-700",
  blocked: "border-rose-200 bg-rose-50 text-rose-700",
  pending: "border-amber-200 bg-amber-50 text-amber-700",
  na: "",
};

export function BookingsView() {
  const router = useRouter();
  const [status, setStatus] = useState("all");
  const [d, setD] = useState<PipelineSummary | null>(null);
  useEffect(() => {
    api.get<PipelineSummary>(`/crm/bookings/pipeline?status=${status}`).then(({ data }) => setD(data));
  }, [status]);

  if (!d) return <Skeleton className="h-96 w-full" />;
  const pct = (n: number) => (d.kpis.total ? `${Math.round((n / d.kpis.total) * 100)}% of bookings` : undefined);
  const kpis: StatItem[] = [
    { label: "Total bookings", value: d.kpis.total, icon: ClipboardList, color: "blue" },
    { label: "Confirmed", value: d.kpis.confirmed, icon: CalendarCheck, color: "green", sub: pct(d.kpis.confirmed) },
    { label: "In progress", value: d.kpis.inProgress, icon: Truck, color: "orange", sub: pct(d.kpis.inProgress) },
    { label: "Ready for delivery", value: d.kpis.readyForDelivery, icon: PackageCheck, color: "violet", sub: pct(d.kpis.readyForDelivery) },
    { label: "Delivered", value: d.kpis.delivered, icon: CircleCheckBig, color: "teal", sub: pct(d.kpis.delivered) },
  ];

  // Keep each KYC state's colour even when some states are empty.
  const kycSlices = [
    { name: "Verified", value: d.kyc.verified, color: "#10b981" },
    { name: "Awaiting verification", value: d.kyc.submitted, color: "#f59e0b" },
    { name: "Rejected", value: d.kyc.rejected, color: "#ef4444" },
    { name: "Not submitted", value: d.kyc.pending, color: "#94a3b8" },
  ].filter((x) => x.value > 0);

  return (
    <div className="space-y-4">
      <StatCards items={kpis} count={5} className="lg:grid-cols-5" />

      <Card>
        <CardHeader><CardTitle className="text-sm">Booking to delivery pipeline</CardTitle></CardHeader>
        <CardContent><StagePipeline stages={d.stages} total={d.kpis.total} /></CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-sm">EV subsidy / incentive</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Eligible bookings" value={d.subsidy.eligible} />
            <Row label="Approved amount" value={fmtMoney(d.subsidy.approvedAmount)} />
            <Row label="Pending verification" value={d.subsidy.pending} />
            <Row label="Disbursed amount" value={fmtMoney(d.subsidy.disbursedAmount)} />
            <Row label="Avg. subsidy per booking" value={fmtMoney(d.subsidy.avgPerBooking)} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">Recent bookings</CardTitle></CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y text-sm">
              {d.rows.slice(0, 5).map((b) => (
                <li key={b.id}>
                  <Link href={`/crm/bookings/${b.id}`} className="flex items-center gap-3 px-4 py-2 hover:bg-muted/40">
                    <VehicleThumb model={b.model} className="size-9" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-mono text-xs">{b.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{b.model} · {b.customer}</span>
                    </span>
                    <Badge variant="outline" className={STAGE_TONE[b.stageState]}>{b.stage}</Badge>
                  </Link>
                </li>
              ))}
              {d.rows.length === 0 && <li className="px-4 py-3 text-muted-foreground">No bookings yet.</li>}
            </ul>
          </CardContent>
        </Card>
        <CategoryBarChart
          title="Buyer KYC"
          data={kycSlices.map(({ name, value }) => ({ name, value }))}
          colors={kycSlices.map((x) => x.color)}
          emptyMessage="No bookings yet."
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Bookings</h3>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {BOOKING_STATUSES.map((s) => <SelectItem key={s} value={s}>{BK_STATUS_LABELS[s]}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          {d.rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No bookings yet.{" "}
              <Link href="/crm/bookings/new" className="text-primary hover:underline">Create one</Link>{" "}
              or book from a lead&apos;s quotation.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Booking</th>
                  <th className="p-3 font-medium">Customer</th>
                  <th className="p-3 font-medium">Vehicle</th>
                  <th className="p-3 font-medium">Dealer</th>
                  <th className="p-3 text-right font-medium">Amount</th>
                  <th className="p-3 font-medium">Current stage</th>
                  <th className="p-3 font-medium">Expected delivery</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="row-actions p-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {d.rows.map((b) => (
                  <tr
                    key={b.id}
                    onClick={openRow(router.push, `/crm/bookings/${b.id}`)}
                    className="cursor-pointer border-b transition-colors last:border-0 hover:bg-accent"
                  >
                    <td className="p-3">
                      <Link href={`/crm/bookings/${b.id}`} className="font-mono text-xs text-primary hover:underline">{b.name}</Link>
                    </td>
                    <td className="p-3"><span className="flex items-center gap-2"><InitialsAvatar name={b.customer} className="size-7 text-[11px]" />{b.customer}</span></td>
                    <td className="p-3"><span className="flex items-center gap-2"><VehicleThumb model={b.model} className="size-8" />{b.model}{b.variant ? ` · ${b.variant}` : ""}</span></td>
                    <td className="p-3 text-muted-foreground">{b.dealer ?? "—"}</td>
                    <td className="p-3 text-right tabular-nums">{fmtMoney(b.amount)}</td>
                    <td className="p-3"><Badge variant="outline" className={STAGE_TONE[b.stageState]}>{b.stage}</Badge></td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">{b.expectedDeliveryAt ? fmtDateTime(b.expectedDeliveryAt) : "—"}</td>
                    <td className="p-3"><Badge variant="outline">{BK_STATUS_LABELS[b.status] ?? b.status}</Badge></td>
                    <td className="row-actions p-2">
                      <RowActions label={b.name} actions={[
                        { label: "Open booking", icon: Eye, href: `/crm/bookings/${b.id}` },
                        { label: "Customer 360", icon: UserRound, href: `/crm/customers/${b.customerId}` },
                        { label: "Raise support ticket", icon: LifeBuoy, href: `/crm/complaints/new?customerId=${b.customerId}&bookingId=${b.id}`, separator: true },
                      ]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value, dot }: { label: string; value: React.ReactNode; dot?: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="flex items-center gap-2 text-muted-foreground">{dot && <span className={`size-2 rounded-full ${dot}`} />}{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  );
}
