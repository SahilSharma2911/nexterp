"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { parseAsString, useQueryState } from "nuqs";
import { useListParams } from "@/hooks/use-list-params";
import { DataTable } from "@/components/data-table/data-table";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { columns } from "./columns";
import { useSuppliers } from "./queries";
import { PARTY_APPROVAL_LABELS, type SuppliersTableMeta } from "./schema";

const STATUSES = [
  { value: "all", label: "All approvals" },
  { value: "DRAFT", label: PARTY_APPROVAL_LABELS.DRAFT },
  { value: "APPROVED", label: PARTY_APPROVAL_LABELS.APPROVED },
  { value: "REJECTED", label: PARTY_APPROVAL_LABELS.REJECTED },
  { value: "SUSPENDED", label: PARTY_APPROVAL_LABELS.SUSPENDED },
];

export function SuppliersTable() {
  const [params, setParams] = useListParams();
  const [search, setSearch] = useState(params.q);
  const [approvalStatus, setApprovalStatus] = useQueryState(
    "approvalStatus",
    parseAsString
      .withDefault("")
      .withOptions({ history: "push", clearOnDefault: true }),
  );

  const { data, isFetching } = useSuppliers({
    page: params.page,
    limit: params.limit,
    q: params.q,
    sort: params.sort,
    approvalStatus,
  });

  useEffect(() => {
    const t = setTimeout(() => {
      if (search !== params.q) setParams({ q: search || null, page: 1 });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const meta: SuppliersTableMeta = {
    sort: params.sort,
    onSort: (field) => {
      const [curField, curDir] = params.sort.split(":");
      let next = `${field}:asc`;
      if (curField === field) {
        next = curDir === "asc" ? `${field}:desc` : curDir === "desc" ? "" : `${field}:asc`;
      }
      setParams({ sort: next || null, page: 1 });
    },
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-sm">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search suppliers…"
            className="pl-8"
          />
        </div>
        <Select
          value={approvalStatus || "all"}
          onValueChange={(v) => {
            setApprovalStatus(v === "all" ? null : v);
            setParams({ page: 1 });
          }}
        >
          <SelectTrigger className="w-[170px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={data?.rows ?? []}
        loading={isFetching && !data}
        meta={meta}
        emptyMessage="No suppliers found."
      />

      <DataTablePagination
        page={params.page}
        limit={params.limit}
        total={data?.total ?? 0}
        onPageChange={(p) => setParams({ page: p })}
        onLimitChange={(l) => setParams({ limit: l, page: 1 })}
      />
    </div>
  );
}
