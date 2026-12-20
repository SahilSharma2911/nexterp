"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { RowSelectionState } from "@tanstack/react-table";
import { Printer, Search, Store, X } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { columns, selectColumn } from "./columns";
import { useItems } from "./queries";
import { COMMON_ITEM_GROUPS, UNCLASSIFIED_LABEL } from "./item-groups";
import type { ItemsTableMeta } from "./schema";

export function ItemsTable({
  group,
  operationalType,
  excludeType,
  basePath = "/stock/items",
}: {
  group?: string;
  // Lock to one role (Products page → FINISHED_GOOD) or hide one (Items page).
  operationalType?: string;
  excludeType?: string;
  // Section the rows link into ("/stock/products" on the Products page).
  basePath?: string;
} = {}) {
  const [params, setParams] = useListParams();
  const [search, setSearch] = useState(params.q);
  // User-selectable group filter — only used when a group isn't locked by the page.
  const [groupFilter, setGroupFilter] = useQueryState(
    "group",
    parseAsString
      .withDefault("")
      .withOptions({ history: "push", clearOnDefault: true }),
  );
  const activeGroup = group ?? (groupFilter || undefined);
  // Ticked items, kept across pages / searches (keys are item ids).
  const [selection, setSelection] = useState<RowSelectionState>({});
  const selectedIds = Object.keys(selection).filter((k) => selection[k]);
  const tableColumns = useMemo(() => [selectColumn, ...columns], []);

  const { data, isFetching } = useItems({
    page: params.page,
    limit: params.limit,
    q: params.q,
    sort: params.sort,
    group: activeGroup,
    operationalType,
    excludeType,
  });

  // Debounce the search box into the URL (and reset to page 1).
  useEffect(() => {
    const t = setTimeout(() => {
      if (search !== params.q) setParams({ q: search || null, page: 1 });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const meta: ItemsTableMeta = {
    sort: params.sort,
    basePath,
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
    <div id="items-list" className="scroll-mt-20 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-sm">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by code, name, group or brand…"
            className="pl-8"
          />
        </div>
        {!group && (
          <Select
            value={groupFilter || "all"}
            onValueChange={(v) => {
              setGroupFilter(v === "all" ? null : v);
              setParams({ page: 1 });
            }}
          >
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="All classifications" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All classifications</SelectItem>
              {COMMON_ITEM_GROUPS.map((g) => (
                <SelectItem key={g} value={g}>
                  {g}
                </SelectItem>
              ))}
              <SelectItem value={UNCLASSIFIED_LABEL}>{UNCLASSIFIED_LABEL}</SelectItem>
            </SelectContent>
          </Select>
        )}
      </div>

      {selectedIds.length > 0 && (
        <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 shadow-sm">
          <span className="text-sm font-semibold">
            {selectedIds.length} item{selectedIds.length === 1 ? "" : "s"} selected
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button asChild size="sm">
              <Link href={`/dms/dealer-stock/allocate?items=${selectedIds.join(",")}`}>
                <Store className="size-4" />
                Allocate to dealer
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href={`/stock/items/labels?ids=${selectedIds.join(",")}`}>
                <Printer className="size-4" />
                Print barcodes
              </Link>
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelection({})}>
              <X className="size-4" />
              Clear
            </Button>
          </div>
        </div>
      )}

      <DataTable
        columns={tableColumns}
        data={data?.rows ?? []}
        loading={isFetching && !data}
        meta={meta}
        emptyMessage="No items found."
        rowSelection={selection}
        onRowSelectionChange={setSelection}
        getRowId={(r) => r.id}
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
