"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/axios";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { fmtDateTime } from "@/lib/format";
import { TEST_DRIVE_STATUSES, TD_STATUS_LABELS, type TestDriveRow } from "./schema";

export function TestDrivesView() {
  const [status, setStatus] = useState("all");
  const [rows, setRows] = useState<TestDriveRow[]>([]);
  useEffect(() => {
    api.get<TestDriveRow[]>(`/crm/test-drives?status=${status}`).then(({ data }) => setRows(data));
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
          {rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No test drives.</p>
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
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id} className="border-b last:border-0">
                    <td className="p-3 font-mono text-xs">{t.name}</td>
                    <td className="p-3">{t.customer}</td>
                    <td className="p-3">{t.model}</td>
                    <td className="p-3 text-muted-foreground">{t.dealer ?? "—"}</td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">{fmtDateTime(t.scheduledAt)}</td>
                    <td className="p-3"><Badge variant="outline">{TD_STATUS_LABELS[t.status] ?? t.status}</Badge></td>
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
