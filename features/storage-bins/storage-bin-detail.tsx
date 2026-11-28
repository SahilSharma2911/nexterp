"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PageHeader } from "@/components/page-header";
import { useCanWrite } from "@/components/session-context";
import { useDeleteStorageBin, useStorageBin } from "./queries";

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium">{value || "—"}</p>
    </div>
  );
}

export function StorageBinDetail({ binId }: { binId: string }) {
  const router = useRouter();
  const canWrite = useCanWrite("stock");
  const { data: b, isLoading } = useStorageBin(binId);
  const del = useDeleteStorageBin();
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (isLoading || !b) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Bin ${b.code}`}
        subtitle={`${b.warehouseName} · Rack ${b.rackCode}`}
        actions={
          <div className="flex items-center gap-2">
            {b.disabled ? (
              <Badge variant="secondary">Disabled</Badge>
            ) : (
              <Badge>Active</Badge>
            )}
            {canWrite && (
              <>
                <Button asChild variant="outline">
                  <Link href={`/stock/bins/${b.id}/edit`}>
                    <Pencil className="size-4" />
                    Edit
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  className="text-destructive"
                  onClick={() => setConfirmOpen(true)}
                >
                  <Trash2 className="size-4" />
                  Delete
                </Button>
              </>
            )}
          </div>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Details</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="Bin Code" value={b.code} />
          <Meta label="Name" value={b.name ?? "—"} />
          <Meta
            label="Rack"
            value={
              <Link
                href={`/stock/racks/${b.rackId}`}
                className="text-primary hover:underline"
              >
                {b.rackCode}
              </Link>
            }
          />
          <Meta label="Warehouse" value={b.warehouseName} />
          <Meta
            label="Items stored"
            value={`${b.itemCount} ${b.itemCount === 1 ? "item" : "items"}`}
          />
        </CardContent>
      </Card>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete bin {b.code}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the bin. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={del.isPending}
              onClick={(e) => {
                e.preventDefault();
                del.mutate(b.id, {
                  onSuccess: () => {
                    setConfirmOpen(false);
                    router.push("/stock/bins");
                  },
                });
              }}
            >
              {del.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
