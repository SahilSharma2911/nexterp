"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useListParams } from "@/hooks/use-list-params";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";
import { COMPONENT_LABELS, type WarrantyComponent } from "./schema";
import { useWarrantyPlans } from "./queries";

export function WarrantyPlansTable() {
  const [params, setParams] = useListParams();
  const [search, setSearch] = useState(params.q);
  const { data, isFetching } = useWarrantyPlans({
    page: params.page,
    limit: params.limit,
    q: params.q,
    sort: params.sort,
  });

  useEffect(() => {
    const t = setTimeout(() => {
      if (search !== params.q) setParams({ q: search || null, page: 1 });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const rows = data?.rows ?? [];

  return (
    <div className="space-y-3">
      <div className="relative max-w-sm">
        <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
        <Input
          placeholder="Search plans…"
          className="pl-8"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          {isFetching && !data ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No warranty plans yet. Create one to define reusable coverage terms.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Code</th>
                  <th className="p-3 font-medium">Name</th>
                  <th className="p-3 font-medium">Coverage</th>
                  <th className="p-3 text-right font-medium">Components</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="p-3">
                      <Link
                        href={`/dms/warranties/plans/${p.id}/edit`}
                        className="font-mono text-xs font-medium text-primary hover:underline"
                      >
                        {p.code}
                      </Link>
                    </td>
                    <td className="p-3 font-medium">{p.name}</td>
                    <td className="p-3 text-muted-foreground">
                      {p.coverages
                        ? p.coverages
                            .map((c) => COMPONENT_LABELS[c.component as WarrantyComponent] ?? c.component)
                            .join(", ")
                        : "—"}
                    </td>
                    <td className="p-3 text-right tabular-nums">{p.coverageCount}</td>
                    <td className="p-3">
                      <Badge variant="outline" className={p.active ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}>
                        {p.active ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {data && data.total > data.limit && (
        <DataTablePagination
          page={data.page}
          limit={data.limit}
          total={data.total}
          onPageChange={(page) => setParams({ page })}
          onLimitChange={(limit) => setParams({ limit, page: 1 })}
        />
      )}
    </div>
  );
}
