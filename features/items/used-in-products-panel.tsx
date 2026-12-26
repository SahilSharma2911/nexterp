"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type Row = { id: string; itemCode: string; itemName: string; qty: number };

// Read-only: which finished Products include this (product-level) item in their
// associated-items list, and the quantity each needs.
export function UsedInProductsPanel({ itemId }: { itemId: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    api
      .get<Row[]>(`/items/${itemId}/used-in`)
      .then(({ data }) => setRows(data))
      .catch(() => setRows([]));
  }, [itemId]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">
          Used in products{rows ? ` (${rows.length})` : ""}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {rows === null ? (
          <p className="py-2 text-sm text-muted-foreground">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Not used in any product yet. Add it to a product&apos;s associated
            items to link it.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {rows.map((p) => (
              <Link key={p.id} href={`/stock/products/${p.id}`}>
                <Badge variant="secondary" className="gap-1 hover:bg-secondary/70">
                  {p.itemCode} — {p.itemName}
                  <span className="rounded bg-background/60 px-1 text-[10px] text-muted-foreground">
                    ×{p.qty}
                  </span>
                </Badge>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
