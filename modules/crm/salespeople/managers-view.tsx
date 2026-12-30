"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/axios";
import { InitialsAvatar, ListSkeleton } from "@/modules/crm/ui";

type Row = {
  id: string; name: string; email: string; active: boolean; dealers: number;
  leads: number; testDrives: number; bookings: number; deliveries: number;
  bookingTarget: number; bookingsOnTarget: number; achievement: number | null; noTarget: number; behind: number; openTasks: number;
};

const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/** Seeka's sales managers — each with their dealers' month and open work. */
export function ManagersView() {
  const router = useRouter();
  const [period, setPeriod] = useState(thisMonth());
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    let alive = true;
    api.get<{ rows: Row[] }>(`/crm/sales-managers?period=${period}`).then(({ data }) => alive && setRows(data.rows)).catch(() => alive && setRows([]));
    return () => { alive = false; };
  }, [period]);

  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-wrap items-center gap-3 border-b p-3">
        <Label htmlFor="sm-month" className="text-sm">Month</Label>
        <Input id="sm-month" type="month" className="w-44" value={period} onChange={(e) => e.target.value && setPeriod(e.target.value)} />
        <span className="text-xs text-muted-foreground">Put a manager on dealers in Dealer Performance → Seeka sales manager. Add one in CRM Settings → Team &amp; logins.</span>
      </div>
      <CardContent className="overflow-x-auto p-0">
        {!rows ? <ListSkeleton /> : rows.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">No Seeka sales managers yet — add one in CRM Settings → Team &amp; logins (role “Seeka Sales Manager”).</p>
        ) : (
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b bg-muted/60 text-left text-[12.5px] text-foreground/75">
                <th className="p-3 font-semibold">Sales manager</th>
                <th className="p-3 text-right font-semibold">Dealers</th>
                <th className="p-3 text-right font-semibold">Leads</th>
                <th className="p-3 text-right font-semibold">Test drives</th>
                <th className="p-3 text-right font-semibold">Bookings</th>
                <th className="p-3 text-right font-semibold">Deliveries</th>
                <th className="p-3 font-semibold">Booking target</th>
                <th className="p-3 text-right font-semibold">Behind</th>
                <th className="p-3 text-right font-semibold">Open tasks</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} onClick={() => router.push(`/crm/salespeople/manager/${r.id}?period=${period}`)} className="cursor-pointer border-b transition-colors last:border-0 hover:bg-accent">
                  <td className="p-3">
                    <span className="flex items-center gap-2.5">
                      <InitialsAvatar name={r.name} className="size-8" />
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 font-semibold">{r.name}{!r.active && <Badge variant="outline" className="text-[10.5px]">Disabled</Badge>}</span>
                        <span className="block truncate text-xs text-muted-foreground">{r.email}</span>
                      </span>
                    </span>
                  </td>
                  <td className="p-3 text-right tabular-nums">{r.dealers}</td>
                  <td className="p-3 text-right tabular-nums">{r.leads}</td>
                  <td className="p-3 text-right tabular-nums">{r.testDrives}</td>
                  <td className="p-3 text-right font-semibold tabular-nums">{r.bookings}</td>
                  <td className="p-3 text-right tabular-nums">{r.deliveries}</td>
                  <td className="p-3">
                    {r.bookingTarget ? (
                      <span className="flex items-center gap-2">
                        <span className="h-1.5 w-20 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(r.achievement ?? 0, 100)}%` }} /></span>
                        <span className="tabular-nums">{r.bookingsOnTarget} / {r.bookingTarget}</span>
                      </span>
                    ) : <span className="text-muted-foreground">{r.dealers ? "No targets set" : "—"}</span>}
                  </td>
                  <td className={`p-3 text-right tabular-nums ${r.behind ? "font-semibold text-rose-600" : ""}`}>{r.behind}</td>
                  <td className="p-3 text-right">{r.openTasks ? <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700">{r.openTasks}</Badge> : <span className="text-muted-foreground">0</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
