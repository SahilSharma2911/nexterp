"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Pencil, Plus } from "lucide-react";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useCanWrite } from "@/components/session-context";
import { fmtMoney, fmtQty } from "@/lib/format";

type ProductBom = {
  bomId: string | null;
  bomName: string | null;
  version: number | null;
  status: string | null;
  components: {
    itemId: string;
    itemCode: string;
    itemName: string;
    uom: string;
    qty: number;
    rate: number;
  }[];
};

// The product's current BoM (its associated component items) shown on the
// product page. "Create BoM" pre-selects this product (and auto-fills from any
// prior BoM); "Open BoM" edits the existing recipe.
export function ProductBomPanel({ itemId }: { itemId: string }) {
  const canWrite = useCanWrite("manufacturing");
  const [bom, setBom] = useState<ProductBom | null>(null);
  useEffect(() => {
    api
      .get<ProductBom>(`/boms/for-item?itemId=${itemId}`)
      .then(({ data }) => setBom(data))
      .catch(() => setBom(null));
  }, [itemId]);
  if (!bom) return null;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm">
          Bill of Materials
          {bom.bomId && (
            <Badge variant="outline" className="font-mono text-[10px]">
              {bom.bomName} · v{bom.version}
            </Badge>
          )}
        </CardTitle>
        {canWrite &&
          (bom.bomId ? (
            <Button asChild size="sm" variant="outline">
              <Link href={`/manufacturing/bom/${bom.bomId}`}>
                <Pencil className="size-4" /> Open BoM
              </Link>
            </Button>
          ) : (
            <Button asChild size="sm">
              <Link href={`/manufacturing/bom/new?itemId=${itemId}`}>
                <Plus className="size-4" /> Create BoM
              </Link>
            </Button>
          ))}
      </CardHeader>
      <CardContent className="p-0">
        {bom.components.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            No components linked yet — create a BoM to define the items that make
            this product.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Component</th>
                <th className="p-3 text-right font-medium">Qty / unit</th>
                <th className="p-3 text-right font-medium">Rate</th>
              </tr>
            </thead>
            <tbody>
              {bom.components.map((c) => (
                <tr key={c.itemId} className="border-b last:border-0">
                  <td className="p-3">
                    <Link href={`/stock/items/${c.itemId}`} className="font-mono text-xs text-primary hover:underline">
                      {c.itemCode}
                    </Link>
                    <span className="ml-2 text-muted-foreground">{c.itemName}</span>
                  </td>
                  <td className="p-3 text-right tabular-nums">{fmtQty(c.qty)} {c.uom}</td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">{fmtMoney(c.rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
