"use client";

import { useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";
import { fmtDateTime } from "@/lib/format";
import { useItemMovements } from "./queries";

// The item's full stock history — every posted purchase receipt, delivery,
// manufacturing issue, transfer and adjustment, labelled by what it means.
export function ItemMovements({ itemId }: { itemId: string }) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const { data, isLoading } = useItemMovements(itemId, page, limit);
  const rows = data?.rows ?? [];

  return (
    <Card className="gap-3">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-sm">Stock movements</CardTitle>
        <Link
          href={`/stock/ledger?item=${itemId}`}
          className="text-xs text-primary hover:underline"
        >
          Open in Stock Ledger
        </Link>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <Skeleton className="h-48 w-full" />
        ) : rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            No stock movements yet. Quantities change only through purchase
            receipts, stock entries, delivery notes and work orders.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Movement</TableHead>
                  <TableHead>Document</TableHead>
                  <TableHead>Warehouse</TableHead>
                  <TableHead className="text-right">In</TableHead>
                  <TableHead className="text-right">Out</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {fmtDateTime(r.postingAt)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-medium">
                        {r.categoryLabel}
                      </Badge>
                      {r.party && (
                        <p className="mt-0.5 text-xs text-muted-foreground">{r.party}</p>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <p className="text-xs text-muted-foreground">{r.voucherType}</p>
                      {r.voucherHref ? (
                        <Link
                          href={r.voucherHref}
                          className="font-mono text-xs text-primary hover:underline"
                        >
                          {r.voucherNo}
                        </Link>
                      ) : (
                        <span className="font-mono text-xs">{r.voucherNo}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/stock/warehouses/${r.warehouseId}`}
                        className="hover:underline"
                      >
                        {r.warehouse}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right font-semibold text-emerald-600 tabular-nums">
                      {r.qty > 0 ? r.qty.toLocaleString("en-IN") : ""}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-rose-600 tabular-nums">
                      {r.qty < 0 ? (-r.qty).toLocaleString("en-IN") : ""}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.balanceAfter.toLocaleString("en-IN")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {(data?.total ?? 0) > 0 && (
          <DataTablePagination
            page={page}
            limit={limit}
            total={data?.total ?? 0}
            onPageChange={setPage}
            onLimitChange={(l) => {
              setLimit(l);
              setPage(1);
            }}
          />
        )}
      </CardContent>
    </Card>
  );
}
