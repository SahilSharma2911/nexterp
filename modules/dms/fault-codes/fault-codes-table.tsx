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
import {
  COMPONENT_LABELS,
  SEVERITY_LABELS,
  type FaultSeverity,
} from "./schema";
import { useFaultCodes } from "./queries";

const SEV_STYLE: Record<FaultSeverity, string> = {
  LOW: "text-muted-foreground",
  MEDIUM: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400",
  HIGH: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  CRITICAL: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400",
};

export function FaultCodesTable() {
  const [params, setParams] = useListParams();
  const [search, setSearch] = useState(params.q);
  const { data, isFetching } = useFaultCodes({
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
          placeholder="Search code / description…"
          className="pl-8"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          {isFetching && !data ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No fault codes yet. Add the diagnostic codes used in warranty checks.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Code</th>
                  <th className="p-3 font-medium">Description</th>
                  <th className="p-3 font-medium">Component</th>
                  <th className="p-3 font-medium">Severity</th>
                  <th className="p-3 font-medium">OEM</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((f) => (
                  <tr key={f.id} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="p-3">
                      <Link
                        href={`/dms/warranties/fault-codes/${f.id}/edit`}
                        className="font-mono text-xs font-medium text-primary hover:underline"
                      >
                        {f.code}
                      </Link>
                    </td>
                    <td className="p-3">{f.description}</td>
                    <td className="p-3 text-muted-foreground">
                      {f.component ? COMPONENT_LABELS[f.component as keyof typeof COMPONENT_LABELS] : "—"}
                    </td>
                    <td className="p-3">
                      <Badge variant="outline" className={SEV_STYLE[f.severity]}>
                        {SEVERITY_LABELS[f.severity]}
                      </Badge>
                    </td>
                    <td className="p-3 text-muted-foreground">
                      {f.oemResponsible ? "Yes" : "—"}
                    </td>
                    <td className="p-3">
                      <Badge variant="outline" className={f.active ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}>
                        {f.active ? "Active" : "Inactive"}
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
