"use client";

import { Eye, CalendarDays } from "lucide-react";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/axios";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { fmtDateTime } from "@/lib/format";
import { TEST_DRIVE_STATUSES, TD_STATUS_LABELS, type TestDriveRow } from "./schema";
import { ListSkeleton, RowActions } from "@/modules/crm/ui";

export function TestDrivesView() {
  const router = useRouter();
  const [status, setStatus] = useState("all");
  const [rows, setRows] = useState<TestDriveRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    api.get<TestDriveRow[]>(`/crm/test-drives?status=${status}`).then(({ data }) => setRows(data)).catch(() => setRows([])).finally(() => setLoaded(true));
  }, [status]);

  return (
    <div className="space-y-3">
      <Select value={status} onValueChange={setStatus}>
        <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All statuses</SelectItem>
          {TEST_DRIVE_STATUSES.map((s) => <SelectItem key={s} value={s}>{TD_STATUS_LABELS[s]}</SelectItem>)}
        </SelectContent>
      </Select>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          {!loaded ? <ListSkeleton /> : rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No test drives yet. Open a{" "}
              <Link href="/crm/leads" className="text-primary hover:underline">
                lead
              </Link>{" "}
              to schedule one.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">TD</th>
                  <th className="p-3 font-medium">Customer</th>
                  <th className="p-3 font-medium">Model</th>
                  <th className="p-3 font-medium">Dealer</th>
                  <th className="p-3 font-medium">When</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="row-actions p-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => t.leadId && router.push(`/crm/leads/${t.leadId}?tab=testdrives`)}
                    className={
                      "border-b last:border-0 " +
                      (t.leadId ? "cursor-pointer hover:bg-muted/40" : "")
                    }
                    title={t.leadId ? "Open the lead to act on this test drive" : undefined}
                  >
                    <td className="p-3 font-mono text-xs">{t.name}</td>
                    <td className="p-3">{t.customer}</td>
                    <td className="p-3">{t.model}</td>
                    <td className="p-3 text-muted-foreground">{t.dealer ?? "—"}</td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">{fmtDateTime(t.scheduledAt)}</td>
                    <td className="p-3"><Badge variant="outline">{TD_STATUS_LABELS[t.status] ?? t.status}</Badge></td>
                    <td className="row-actions p-2" onClick={(e) => e.stopPropagation()}>
                      <RowActions label={t.name} actions={[
                        !!t.leadId && { label: "Open lead (complete / reschedule)", icon: Eye, href: `/crm/leads/${t.leadId}` },
                        { label: "All test drives calendar", icon: CalendarDays, href: "/crm/follow-ups", separator: !!t.leadId },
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
