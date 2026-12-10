"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { api } from "@/lib/axios";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { fmtDateTime } from "@/lib/format";
import type { ListResponse } from "@/lib/api-list";

type Row = { id: string; code: string; name: string; mobile: string; city: string | null; source: string | null; leadCount: number; createdAt: string };

export function CustomersView() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    const t = setTimeout(() => {
      const params = new URLSearchParams({ page: "1", limit: "50", sort: "createdAt:desc" });
      if (q) params.set("q", q);
      api.get<ListResponse<Row>>(`/crm/customers?${params}`).then(({ data }) => setRows(data.rows));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="space-y-3">
      <div className="relative max-w-sm">
        <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
        <Input className="pl-8" placeholder="Search name / mobile / email…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          {rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No customers yet — they&apos;re created when a lead is captured.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Customer</th>
                  <th className="p-3 font-medium">Mobile</th>
                  <th className="p-3 font-medium">City</th>
                  <th className="p-3 font-medium">Source</th>
                  <th className="p-3 text-right font-medium">Leads</th>
                  <th className="p-3 font-medium">Since</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="p-3">
                      <Link href={`/crm/customers/${c.id}`} className="font-medium text-primary hover:underline">{c.name}</Link>
                      <span className="ml-2 font-mono text-xs text-muted-foreground">{c.code}</span>
                    </td>
                    <td className="p-3">{c.mobile}</td>
                    <td className="p-3 text-muted-foreground">{c.city ?? "—"}</td>
                    <td className="p-3 text-muted-foreground">{c.source ?? "—"}</td>
                    <td className="p-3 text-right tabular-nums">{c.leadCount}</td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">{fmtDateTime(c.createdAt)}</td>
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
