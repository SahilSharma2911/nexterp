"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { RowSelectionState } from "@tanstack/react-table";
import { Search, Truck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable } from "@/components/data-table/data-table";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";
import { columns, selectColumn } from "./finished-goods-columns";
import type { FinishedGoodRow } from "@/lib/services/finished-goods";

// Finished-goods list on the shared DataTable — same search + pagination UX as
// /stock/items. The full set is loaded server-side, so search & paging are done
// client-side here over the in-memory array. Tick rows → create vehicle units.
export function FinishedGoodsProducts({ products }: { products: FinishedGoodRow[] }) {
  const router = useRouter();
  const [selection, setSelection] = useState<RowSelectionState>({});
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  const selectedIds = Object.keys(selection).filter((k) => selection[k]);
  const tableColumns = useMemo(() => [selectColumn, ...columns], []);

  // Client-side search over code / name / variant / department.
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      [p.itemCode, p.itemName, p.variantOf ?? "", ...p.byDepartment.map((d) => d.name)]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [products, search]);

  const total = filtered.length;
  const pageRows = useMemo(
    () => filtered.slice((page - 1) * limit, page * limit),
    [filtered, page, limit],
  );

  const go = () => router.push(`/dms/vehicles/new?items=${selectedIds.join(",")}`);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-sm">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by code, name, variant or team…"
            className="pl-8"
          />
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 shadow-sm">
          <span className="text-sm font-semibold">
            {selectedIds.length} model{selectedIds.length === 1 ? "" : "s"} selected
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={go}>
              <Truck className="size-4" />
              Create units &amp; allocate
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
        data={pageRows}
        emptyMessage="No finished goods yet. An item appears here once it has a BoM — define one in Manufacturing › BOM."
        rowSelection={selection}
        onRowSelectionChange={setSelection}
        getRowId={(r) => r.itemId}
      />

      <DataTablePagination
        page={page}
        limit={limit}
        total={total}
        onPageChange={setPage}
        onLimitChange={(l) => {
          setLimit(l);
          setPage(1);
        }}
      />
    </div>
  );
}
