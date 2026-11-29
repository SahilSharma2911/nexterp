"use client";

import { MoreHorizontal, CircleCheck, CircleX } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCanWrite } from "@/components/session-context";
import { useFulfillReservation, useReleaseReservation } from "./queries";
import type { Reservation } from "./schema";

export function CellAction({ reservation }: { reservation: Reservation }) {
  const canWrite = useCanWrite("stock");
  const release = useReleaseReservation();
  const fulfill = useFulfillReservation();

  if (!canWrite || reservation.status !== "ACTIVE") return null;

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
            onClick={() => fulfill.mutate(reservation.id)}
            disabled={fulfill.isPending}
          >
            <CircleCheck className="size-4" />
            Fulfill (issued)
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => release.mutate(reservation.id)}
            disabled={release.isPending}
          >
            <CircleX className="size-4" />
            Release
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
