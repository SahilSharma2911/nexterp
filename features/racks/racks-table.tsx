"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { useListParams } from "@/hooks/use-list-params";
import { DataTable } from "@/components/data-table/data-table";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";
import { Input } from "@/components/ui/input";
import { Combobox } from "@/components/ui/combobox";
import { useWarehouseOptions } from "@/features/warehouses/queries";
import { columns } from "./columns";
import { useRacks } from "./queries";
import type { RacksTableMeta } from "./schema";

export function RacksTable() {
  const [params, setParams] = useListParams();
  const [search, setSearch] = useState(params.q);
  const [warehouseId, setWarehouseId] = useState("");
  const { data: warehouses = [] } = useWarehouseOptions();

  const { data, isFetching } = useRacks({
    page: params.page,
    limit: params.limit,
    q: params.q,
    sort: params.sort,
    warehouseId: warehouseId || undefined,
  });

  useEffect(() => {
    const t = setTimeout(() => {
      if (search !== params.q) setParams({ q: search || null, page: 1 });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const meta: RacksTableMeta = {
    sort: params.sort,
    onSort: (field) => {
      const [curField, curDir] = params.sort.split(":");
      let next = `${field}:asc`;
      if (curField === field) {
        next =
          curDir === "asc"
            ? `${field}:desc`
            : curDir === "desc"
              ? ""
              : `${field}:asc`;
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
            placeholder="Search racks…"
            className="pl-8"
          />
        </div>
        <Combobox
          className="w-56"
          options={[
            { value: "", label: "All warehouses" },
            ...warehouses.map((w) => ({ value: w.id, label: w.warehouseName })),
          ]}
          value={warehouseId}
          onChange={(v) => {
            setWarehouseId(v);
            setParams({ page: 1 });
          }}
          placeholder="All warehouses"
          searchPlaceholder="Search warehouses…"
        />
      </div>

      <DataTable
        columns={columns}
        data={data?.rows ?? []}
        loading={isFetching && !data}
        meta={meta}
        emptyMessage="No racks found."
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
