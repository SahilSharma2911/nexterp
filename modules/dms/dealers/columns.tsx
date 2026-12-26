"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Building2, Store } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { sortableHeader } from "@/components/data-table/sortable-header";
import { CellAction } from "./cell-action";
import type { Dealer } from "./schema";

export const columns: ColumnDef<Dealer>[] = [
  {
    accessorKey: "code",
    header: sortableHeader<Dealer>("code", "Code"),
    cell: ({ row }) => (
      <Link
        href={`/dms/dealers/${row.original.id}`}
        className="font-mono text-xs font-medium text-primary hover:underline"
      >
        {row.original.code}
      </Link>
    ),
  },
  {
    accessorKey: "name",
    header: sortableHeader<Dealer>("name", "Dealer"),
    cell: ({ row }) => (
      <Link
        href={`/dms/dealers/${row.original.id}`}
        className="font-medium hover:underline"
      >
        {row.original.name}
      </Link>
    ),
  },
  {
    id: "relationship",
    header: "Type / Distributor",
    cell: ({ row }) => {
      const d = row.original;
      if (d.partyType === "DISTRIBUTOR")
        return (
          <Badge className="gap-1 bg-primary/10 text-primary hover:bg-primary/10">
            <Building2 className="size-3" /> Distributor
          </Badge>
        );
      // A dealer: either under a distributor, or independent.
      return d.parentDistributorName ? (
        <span className="inline-flex items-center gap-1.5 text-sm">
          <Building2 className="size-3.5 text-muted-foreground" />
          <span className="text-muted-foreground">under</span>
          <span className="font-medium">{d.parentDistributorName}</span>
        </span>
      ) : (
        <Badge variant="outline" className="gap-1 text-muted-foreground">
          <Store className="size-3" /> Independent
        </Badge>
      );
    },
  },
  {
    id: "location",
    header: "Location",
    cell: ({ row }) => {
      const parts = [row.original.city, row.original.state].filter(Boolean);
      return parts.length ? (
        parts.join(", ")
      ) : (
        <span className="text-muted-foreground">—</span>
      );
    },
  },
  {
    accessorKey: "vehicleCount",
    header: "Vehicles",
    cell: ({ row }) => (
      <span className="tabular-nums">{row.original.vehicleCount}</span>
    ),
  },
  {
    id: "login",
    header: "Portal login",
    cell: ({ row }) =>
      row.original.loginEmail ? (
        <span className="text-xs text-muted-foreground">{row.original.loginEmail}</span>
      ) : (
        <Badge variant="outline" className="text-muted-foreground">
          No login
        </Badge>
      ),
  },
  {
    id: "status",
    header: "Status",
    cell: ({ row }) =>
      row.original.disabled ? (
        <Badge variant="secondary">Disabled</Badge>
      ) : (
        <Badge>Active</Badge>
      ),
  },
  {
    id: "actions",
    cell: ({ row }) => <CellAction dealer={row.original} />,
  },
];
