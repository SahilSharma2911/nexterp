"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useCanWrite } from "@/components/session-context";
import { useDeleteSupplier } from "./queries";
import type { Supplier } from "./schema";

export function CellAction({ supplier }: { supplier: Supplier }) {
  const router = useRouter();
  const canWrite = useCanWrite("buying");
  const del = useDeleteSupplier();
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!canWrite) return null;

  return (
    <div className="text-right">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-8">
            <MoreHorizontal className="size-4" />
            <span className="sr-only">Open menu</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>Actions</DropdownMenuLabel>
          <DropdownMenuItem
            onClick={() => router.push(`/buying/suppliers/${supplier.id}`)}
          >
            <Eye className="size-4" />
            View
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => router.push(`/buying/suppliers/${supplier.id}/edit`)}
          >
            <Pencil className="size-4" />
            Edit
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setConfirmOpen(true)}
          >
            <Trash2 className="size-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={<>Delete {supplier.supplierName}?</>}
        description={<>This permanently removes the supplier. This action cannot be
              undone.</>}
        onConfirm={() => del.mutateAsync(supplier.id)}
      />
    </div>
  );
}
