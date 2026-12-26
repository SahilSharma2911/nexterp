"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/user-avatar";
import { sortableHeader } from "@/components/data-table/sortable-header";
import { fmtDateTime } from "@/lib/format";
import { ROLES } from "@/lib/permissions";
import { CellAction } from "./cell-action";
import type { UserRow } from "./schema";

const roleLabel = (role: string) =>
  ROLES.find((r) => r.value === role)?.label ?? role;

export const columns: ColumnDef<UserRow>[] = [
  {
    accessorKey: "name",
    header: sortableHeader<UserRow>("name", "Name"),
    cell: ({ row }) => {
      // A dealer login is a user, but it's managed on its dealership page.
      const href =
        row.original.role === "DEALER" && row.original.dealerId
          ? `/dms/dealers/${row.original.dealerId}`
          : `/settings/users/${row.original.id}/edit`;
      return (
        <Link
          href={href}
          className="flex items-center gap-2.5 font-medium text-primary hover:underline"
        >
          <UserAvatar
            name={row.original.name}
            src={row.original.avatarUrl}
            className="size-7"
          />
          {row.original.name}
        </Link>
      );
    },
  },
  {
    accessorKey: "email",
    header: sortableHeader<UserRow>("email", "Email"),
    cell: ({ row }) =>
      row.original.hasLogin ? (
        <span className="text-muted-foreground">{row.original.email}</span>
      ) : (
        <span className="text-xs text-amber-600 dark:text-amber-400">No login</span>
      ),
  },
  {
    accessorKey: "role",
    header: sortableHeader<UserRow>("role", "Role"),
    cell: ({ row }) => (
      <div className="flex flex-col gap-0.5">
        <Badge variant="secondary" className="w-fit">
          {roleLabel(row.original.role)}
        </Badge>
        {row.original.role === "DEALER" && row.original.dealerName && (
          row.original.dealerId ? (
            <Link
              href={`/dms/dealers/${row.original.dealerId}`}
              className="text-xs text-primary hover:underline"
            >
              {row.original.dealerName}
            </Link>
          ) : (
            <span className="text-xs text-muted-foreground">{row.original.dealerName}</span>
          )
        )}
        {row.original.role !== "DEALER" && row.original.departmentName && (
          <span className="text-xs text-muted-foreground">
            {row.original.departmentName}
          </span>
        )}
      </div>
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
    accessorKey: "createdAt",
    header: sortableHeader<UserRow>("createdAt", "Created"),
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        {fmtDateTime(row.original.createdAt)}
      </span>
    ),
  },
  {
    id: "actions",
    cell: ({ row }) => <CellAction user={row.original} />,
  },
];
