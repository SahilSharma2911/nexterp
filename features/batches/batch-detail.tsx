"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Boxes,
  CalendarClock,
  Factory,
  Layers,
  Pencil,
  ScanLine,
  Trash2,
  Truck,
  Warehouse,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DetailHeader, Field } from "@/components/detail/detail-shell";
import { Barcode } from "@/components/barcode";
import { useCanWrite } from "@/components/session-context";
import { fmtQty } from "@/lib/format";
import { entityBarcode } from "@/lib/entity-barcode";
import { Printer } from "lucide-react";
import { ExpiryBadge, QualityBadge, fmtDate } from "./columns";
import { useBatch, useDeleteBatch } from "./queries";

// Units contained in a lot share the lot barcode + a 1-based index — the same
// formula the printable label sheet uses, so the list and the labels match.
const UNIT_CAP = 500;
function lotUnits(itemCode: string, batchNo: string, onHand: number) {
  const n = Math.round(onHand);
  const base = entityBarcode(itemCode, batchNo);
  return Array.from({ length: Math.min(n, UNIT_CAP) }, (_, i) => ({
    index: i + 1,
    barcode: `${base}-${String(i + 1).padStart(3, "0")}`,
  }));
}

const dash = <span className="text-muted-foreground">—</span>;

export function BatchDetail({
  batchId,
  backToItemId,
}: {
  batchId: string;
  // When opened under an item (/stock/items/[id]/batches/[batchId]) deletes
  // return to the item; otherwise to the standalone batches list.
  backToItemId?: string;
}) {
  const router = useRouter();
  const canWrite = useCanWrite("stock");
  const { data: b, isLoading } = useBatch(batchId);
  const del = useDeleteBatch();
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (isLoading || !b) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }

  const code = b.barcode || b.batchNo;

  return (
    <div className="space-y-4">
      <DetailHeader
        icon={Layers}
        title={b.batchNo}
        titleMono
        subtitle={`${b.itemCode} · ${b.itemName}`}
        badge={
          <div className="flex items-center gap-2">
            <ExpiryBadge status={b.expiry} days={b.daysToExpiry} />
            <QualityBadge quality={b.quality} />
          </div>
        }
        stats={[{ label: "On hand", value: fmtQty(b.onHand) }]}
        actions={
          canWrite && (
            <>
              <Button asChild variant="outline" size="sm">
                <Link
                  href={
                    backToItemId
                      ? `/stock/items/${backToItemId}/batches/${b.id}/edit`
                      : `/stock/batches/${b.id}/edit`
                  }
                >
                  <Pencil className="size-4" />
                  Edit
                </Link>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="text-destructive"
                onClick={() => setConfirmOpen(true)}
              >
                <Trash2 className="size-4" />
                Delete
              </Button>
            </>
          )
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Layers className="size-4 text-muted-foreground" />
              Batch details
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field
              icon={Boxes}
              label="Item"
              value={
                <Link
                  href={`/stock/items/${b.itemId}`}
                  className="text-primary hover:underline"
                >
                  {b.itemCode} · {b.itemName}
                </Link>
              }
            />
            <Field
              icon={Boxes}
              label="On hand"
              value={`${fmtQty(b.onHand)} (received ${fmtQty(b.qty)})`}
            />
            <Field
              icon={Warehouse}
              label="Warehouse"
              value={b.warehouseName ?? dash}
            />
            <Field
              icon={Factory}
              label="Manufactured"
              value={b.mfgDate ? fmtDate(b.mfgDate) : dash}
            />
            <Field
              icon={CalendarClock}
              label="Expiry"
              value={b.expiryDate ? fmtDate(b.expiryDate) : dash}
            />
            <Field icon={Truck} label="Supplier" value={b.supplier ?? dash} />
            {b.notes && (
              <Field
                icon={Pencil}
                label="Notes"
                value={b.notes}
                className="sm:col-span-2"
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ScanLine className="size-4 text-muted-foreground" />
              Batch barcode
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-center py-4">
            <Barcode value={code} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2 text-sm">
            <ScanLine className="size-4 text-muted-foreground" />
            Units in this lot ({Math.round(b.onHand)})
          </CardTitle>
          {b.onHand > 0 && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/stock/items/${b.itemId}/batches/${b.id}/labels`}>
                <Printer className="size-4" />
                Print labels
              </Link>
            </Button>
          )}
        </CardHeader>
        <CardContent className="p-0">
          {b.onHand <= 0 ? (
            <p className="px-6 pb-5 text-sm text-muted-foreground">
              No units in stock for this lot.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Unit</th>
                  <th className="p-3 font-medium">Barcode</th>
                </tr>
              </thead>
              <tbody>
                {lotUnits(b.itemCode, b.batchNo, b.onHand).map((u) => (
                  <tr key={u.index} className="border-b last:border-0">
                    <td className="p-3 tabular-nums text-muted-foreground">
                      {u.index} / {Math.round(b.onHand)}
                    </td>
                    <td className="p-3 font-mono text-xs">{u.barcode}</td>
                  </tr>
                ))}
                {Math.round(b.onHand) > UNIT_CAP && (
                  <tr>
                    <td
                      colSpan={2}
                      className="p-3 text-xs text-muted-foreground"
                    >
                      Showing first {UNIT_CAP} of {Math.round(b.onHand)} units —
                      use Print labels for the full set.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={<>Delete batch {b.batchNo}?</>}
        description={<>This permanently removes the batch record.</>}
        onConfirm={async () => {
          await del.mutateAsync(b.id);
          router.push(
            backToItemId
              ? `/stock/items/${backToItemId}?tab=batches`
              : "/stock/batches",
          );
        }}
      />
    </div>
  );
}
