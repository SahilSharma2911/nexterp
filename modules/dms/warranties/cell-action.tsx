"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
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
import { COMPONENT_LABELS, type Warranty } from "./schema";
import { useDeleteWarranty } from "./queries";

export function CellAction({ warranty }: { warranty: Warranty }) {
  const router = useRouter();
  const del = useDeleteWarranty();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const canWrite = useCanWrite("dms");

  if (!canWrite) return null;

  const title = `${warranty.vehicle} · ${COMPONENT_LABELS[warranty.component]}`;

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
            onClick={() => router.push(`/dms/warranties/${warranty.id}/edit`)}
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
        title={<>Delete {title}?</>}
        description={<>This permanently removes the warranty. Warranties with claims
              can&apos;t be deleted — void them instead.</>}
        onConfirm={() => del.mutateAsync(warranty.id)}
      />
    </div>
  );
}
