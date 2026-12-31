"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarCheck, CircleCheckBig, ClipboardList, PackageCheck, Truck, Eye, UserRound, LifeBuoy, X, IndianRupee } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  const pathname = usePathname();
  const sp = useSearchParams();
  // A clicked pipeline stage filters the list below; kept in the URL so Back returns to it.
  const stage = sp.get("stage");
  const setStage = (k: string | null) => {
    const next = new URLSearchParams(sp.toString());
    if (k) next.set("stage", k); else next.delete("stage");
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
    if (k) requestAnimationFrame(() => document.getElementById("bookings-list")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  // "Balance pending" (from recorded payments) — also kept in the URL.
  const balance = sp.get("balance") === "PENDING" ? "PENDING" : null;
  const setBalance = (on: boolean) => {
    const next = new URLSearchParams(sp.toString());
    if (on) next.set("balance", "PENDING"); else next.delete("balance");
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  };
  const [status, setStatus] = useState("all");
  const [d, setD] = useState<PipelineSummary | null>(null);
  useEffect(() => {
    api.get<PipelineSummary>(`/crm/bookings/pipeline?status=${status}${balance ? "&balance=PENDING" : ""}`).then(({ data }) => setD(data));
  }, [status, balance]);

  if (!d) return <Skeleton className="h-96 w-full" />;
  const stageLabel = stage ? d.stages.find((s) => s.key === stage)?.label ?? null : null;
  const rows = stageLabel ? d.rows.filter((b) => b.doneStages.includes(stage!)) : d.rows;
  const pct = (n: number) => (d.kpis.total ? `${Math.round((n / d.kpis.total) * 100)}% of bookings` : undefined);
  const kpis: StatItem[] = [
    { label: "Total bookings", value: d.kpis.total, icon: ClipboardList, color: "blue" },
    { label: "Confirmed", value: d.kpis.confirmed, icon: CalendarCheck, color: "green", sub: pct(d.kpis.confirmed) },
    { label: "In progress", value: d.kpis.inProgress, icon: Truck, color: "orange", sub: pct(d.kpis.inProgress) },
    { label: "Ready for delivery", value: d.kpis.readyForDelivery, icon: PackageCheck, color: "violet", sub: pct(d.kpis.readyForDelivery) },
    { label: "Delivered", value: d.kpis.delivered, icon: CircleCheckBig, color: "teal", sub: pct(d.kpis.delivered) },
    {
      label: "Balance pending", value: d.kpis.balancePending, icon: IndianRupee, color: "orange",
      sub: `${fmtMoney(d.kpis.amountDue)} due (recorded)`, href: `${pathname}?balance=PENDING`,
    },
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
      <StatCards items={kpis} count={6} className="sm:grid-cols-3 lg:grid-cols-6" />

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Booking to delivery pipeline</CardTitle>
          <p className="text-xs text-muted-foreground">Click a stage to see the bookings that have reached it.</p>
        </CardHeader>
        <CardContent><StagePipeline stages={d.stages} total={d.kpis.total} active={stage} onSelect={setStage} /></CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* EV subsidy / incentive card removed (client's call) — subsidies are out of scope for now. */}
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

      <div id="bookings-list" className="flex scroll-mt-4 flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <h3 className="text-sm font-medium">Bookings</h3>
          {balance && (
            <Badge variant="outline" className="gap-1 border-primary/30 bg-primary/10 text-primary">
              Balance pending
              <button type="button" onClick={() => setBalance(false)} aria-label="Clear balance filter" className="-mr-1 rounded-full p-0.5 hover:bg-primary/15"><X className="size-3" /></button>
            </Badge>
          )}
          {stageLabel && (
            <Badge variant="outline" className="gap-1 border-primary/30 bg-primary/10 text-primary">
              Reached: {stageLabel}
              <button type="button" onClick={() => setStage(null)} aria-label="Clear stage filter" className="-mr-1 rounded-full p-0.5 hover:bg-primary/15"><X className="size-3" /></button>
            </Badge>
          )}
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <Select value={balance ?? "all"} onValueChange={(v) => setBalance(v === "PENDING")}>
            <SelectTrigger className="w-44" aria-label="Balance"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any balance</SelectItem>
              <SelectItem value="PENDING">Balance pending</SelectItem>
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {BOOKING_STATUSES.map((s) => <SelectItem key={s} value={s}>{BK_STATUS_LABELS[s]}</SelectItem>)}
            </SelectContent>
          </Select>
        </span>
      </div>
      <Card>
        <CardContent className="list-scroll p-0">
          {rows.length === 0 && stageLabel ? (
            <div className="p-6 text-center text-sm text-muted-foreground">
              No bookings have reached {stageLabel} yet.{" "}
              <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setStage(null)}>Show all</Button>
            </div>
          ) : rows.length === 0 && balance ? (
            <div className="p-6 text-center text-sm text-muted-foreground">
              No bookings with a balance pending.{" "}
              <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setBalance(false)}>Show all</Button>
            </div>
          ) : rows.length === 0 ? (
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
                  <th className="p-3 text-right font-medium">Balance</th>
                  <th className="p-3 font-medium">Current stage</th>
                  <th className="p-3 font-medium">Expected delivery</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="row-actions p-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => (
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
                    <td className="p-3 text-right tabular-nums">
                      {b.status === "CANCELLED" ? "—" : b.balance > 0 ? fmtMoney(b.balance) : <span className="text-muted-foreground">Nil</span>}
                      <span className="block text-[11px] text-muted-foreground">{b.paymentStatus ?? "Not recorded"}</span>
                    </td>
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

