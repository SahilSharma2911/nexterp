"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, Eye, LifeBuoy, Copy, Users } from "lucide-react";
import { api } from "@/lib/axios";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { fmtDateTime } from "@/lib/format";
import type { ListResponse } from "@/lib/api-list";
import { InitialsAvatar, ListSkeleton, RowActions } from "@/modules/crm/ui";

type Row = { id: string; code: string; name: string; mobile: string; city: string | null; source: string | null; leadCount: number; createdAt: string };

export function CustomersView() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      const params = new URLSearchParams({ page: "1", limit: "50", sort: "createdAt:desc" });
      if (q) params.set("q", q);
      api.get<ListResponse<Row>>(`/crm/customers?${params}`).then(({ data }) => setRows(data.rows)).catch(() => setRows([])).finally(() => setLoaded(true));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="space-y-3">
      <Card className="gap-0 py-0">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <div className="relative min-w-56 flex-1 sm:max-w-sm">
            <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Search name / mobile / email…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search customers" />
          </div>
          {loaded && <span className="ml-auto text-sm text-muted-foreground">{rows.length} customer{rows.length === 1 ? "" : "s"}</span>}
        </div>
        <CardContent className="overflow-x-auto p-0">
          {!loaded ? <ListSkeleton /> : rows.length === 0 ? (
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
                  <th className="row-actions p-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} onClick={() => router.push(`/crm/customers/${c.id}`)} className="cursor-pointer border-b last:border-0">
                    <td className="p-3">
                      <span className="flex items-center gap-2.5">
                        <InitialsAvatar name={c.name} className="size-8" />
                        <span>
                          <Link href={`/crm/customers/${c.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold hover:text-primary hover:underline">{c.name}</Link>
                          <span className="block font-mono text-xs text-muted-foreground">{c.code}</span>
                        </span>
                      </span>
                    </td>
                    <td className="p-3">{c.mobile}</td>
                    <td className="p-3 text-muted-foreground">{c.city ?? "—"}</td>
                    <td className="p-3 text-muted-foreground">{c.source ?? "—"}</td>
                    <td className="p-3 text-right tabular-nums">{c.leadCount}</td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">{fmtDateTime(c.createdAt)}</td>
                    <td className="row-actions p-2" onClick={(e) => e.stopPropagation()}>
                      <RowActions label={c.name} actions={[
                        { label: "Customer 360", icon: Eye, href: `/crm/customers/${c.id}` },
                        { label: "Raise support ticket", icon: LifeBuoy, href: `/crm/complaints/new?customerId=${c.id}` },
                        { label: "Copy mobile", icon: Copy, onSelect: () => navigator.clipboard?.writeText(c.mobile) },
                        { label: "Review duplicates", icon: Users, href: "/crm/customers/duplicates", separator: true },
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
