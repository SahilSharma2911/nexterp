"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Boxes,
  Hash,
  IndianRupee,
  MapPin,
  Pencil,
  Receipt,
  ScanLine,
  Trash2,
  Truck,
  Warehouse,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmtMoney } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DetailHeader, Field } from "@/components/detail/detail-shell";
import { Barcode } from "@/components/barcode";
import { useCanWrite } from "@/components/session-context";
import { SerialStatusBadge } from "./columns";
import { useSerial, useDeleteSerial } from "./queries";

const dash = <span className="text-muted-foreground">—</span>;

export function SerialDetail({
  serialId,
  backToItemId,
  basePath = "/stock/items",
}: {
  serialId: string;
  // When opened under an item (/stock/items/[id]/units/[serialId]) edit/delete
  // stay under the item; otherwise they use the standalone serials route.
  backToItemId?: string;
  // Section the parent item lives under ("/stock/items" or "/stock/products").
  basePath?: string;
}) {
  const router = useRouter();
  const canWrite = useCanWrite("stock");
  const { data: s, isLoading } = useSerial(serialId);
  const del = useDeleteSerial();
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (isLoading || !s) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }

  const code = s.barcode || s.serialNo;

  return (
    <div className="space-y-4">
      <DetailHeader
        icon={Hash}
        title={s.serialNo}
        titleMono
        subtitle={`${s.itemCode} · ${s.itemName}`}
        badge={<SerialStatusBadge status={s.status} />}
        actions={
          canWrite && (
            <>
              <Button asChild variant="outline" size="sm">
                <Link
                  href={
                    backToItemId
                      ? `${basePath}/${backToItemId}/units/${s.id}/edit`
                      : `/stock/serials/${s.id}/edit`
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
              <Hash className="size-4 text-muted-foreground" />
              Serial details
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field
              icon={Boxes}
              label="Item"
              value={
                <Link
                  href={`${basePath}/${s.itemId}`}
                  className="text-primary hover:underline"
                >
                  {s.itemCode} · {s.itemName}
                </Link>
              }
            />
            <Field
              icon={Warehouse}
              label="Warehouse"
              value={s.warehouseName ?? dash}
            />
            {s.storageBin && (
              <Field icon={MapPin} label="Location (rack / bin)" value={s.storageBin} />
            )}
            {s.supplierName && (
              <Field icon={Truck} label="Supplier" value={s.supplierName} />
            )}
            {s.inVoucherNo && (
              <Field
                icon={Receipt}
                label="Received via"
                value={`${s.inVoucherType ?? "Receipt"} · ${s.inVoucherNo}`}
              />
            )}
            {s.unitCost != null && (
              <Field icon={IndianRupee} label="Unit cost" value={fmtMoney(s.unitCost)} />
            )}
            {s.notes && (
              <Field
                icon={Pencil}
                label="Notes"
                value={s.notes}
                className="sm:col-span-2"
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ScanLine className="size-4 text-muted-foreground" />
              Serial barcode
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-center py-4">
            <Barcode value={code} />
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={<>Delete serial {s.serialNo}?</>}
        description={<>This permanently removes the serial record.</>}
        onConfirm={async () => {
          await del.mutateAsync(s.id);
          router.push(
            backToItemId
              ? `${basePath}/${backToItemId}?tab=serials`
              : "/stock/serials",
          );
        }}
      />
    </div>
  );
}
