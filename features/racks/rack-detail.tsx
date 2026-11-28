"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Boxes, Pencil, Plus, Trash2 } from "lucide-react";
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
import { useDeleteRack, useRack } from "./queries";

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium">{value || "—"}</p>
    </div>
  );
}

export function RackDetail({ rackId }: { rackId: string }) {
  const router = useRouter();
  const canWrite = useCanWrite("stock");
  const { data: r, isLoading } = useRack(rackId);
  const del = useDeleteRack();
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (isLoading || !r) {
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
        title={`Rack ${r.code}`}
        subtitle={r.warehouseName}
        actions={
          <div className="flex items-center gap-2">
            {r.disabled ? (
              <Badge variant="secondary">Disabled</Badge>
            ) : (
              <Badge>Active</Badge>
            )}
            {canWrite && (
              <>
                <Button asChild variant="outline">
                  <Link href={`/stock/bins/new?rackId=${r.id}`}>
                    <Plus className="size-4" />
                    Add bin
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href={`/stock/racks/${r.id}/edit`}>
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
          <Meta label="Rack Code" value={r.code} />
          <Meta label="Name" value={r.name ?? "—"} />
          <Meta label="Warehouse" value={r.warehouseName} />
          <Meta label="Aisle / Zone" value={r.aisle ?? "—"} />
          <Meta
            label="Bins"
            value={
              <Link
                href={`/stock/bins?rackId=${r.id}`}
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                <Boxes className="size-3.5" />
                {r.binCount} {r.binCount === 1 ? "bin" : "bins"}
              </Link>
            }
          />
        </CardContent>
      </Card>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete rack {r.code}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the rack. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={del.isPending}
              onClick={(e) => {
                e.preventDefault();
                del.mutate(r.id, {
                  onSuccess: () => {
                    setConfirmOpen(false);
                    router.push("/stock/racks");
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
