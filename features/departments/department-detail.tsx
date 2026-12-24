"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Pencil, Trash2, Users, Warehouse, UserCog, Boxes, Mail, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { UserAvatar } from "@/components/user-avatar";
import { ROLES } from "@/lib/permissions";
import { ACCESS_ROLE_LABELS } from "./schema";
import { useDepartment, useDeleteDepartment } from "./queries";

const roleLabel = (role: string) =>
  ROLES.find((r) => r.value === role)?.label ?? role;

export function DepartmentDetail({ departmentId }: { departmentId: string }) {
  const router = useRouter();
  const { data: d, isLoading } = useDepartment(departmentId);
  const del = useDeleteDepartment();
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (isLoading || !d) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Banner header */}
      <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="relative h-32 bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 dark:from-slate-800 dark:via-indigo-950 dark:to-slate-900">
          {d.imageUrl && (
            <Image
              src={d.imageUrl}
              alt=""
              fill
              sizes="1200px"
              className="object-cover"
              unoptimized
            />
          )}
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3 px-6 pb-4 pt-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{d.name}</h1>
              <Badge variant="outline">
                {ACCESS_ROLE_LABELS[d.accessRole] ?? d.accessRole}
              </Badge>
              {d.disabled ? (
                <Badge variant="secondary">Disabled</Badge>
              ) : (
                <Badge>Active</Badge>
              )}
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {d.memberCount} member{d.memberCount === 1 ? "" : "s"}
              {d.managerName ? ` · managed by ${d.managerName}` : ""}
            </p>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline">
              <Link href={`/settings/departments/${d.id}/edit`}>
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
          </div>
        </div>
      </div>

      {/* Facts */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-start gap-3 p-4">
            <ShieldCheck className="mt-0.5 size-5 text-muted-foreground" />
            <div>
              <p className="text-xs text-muted-foreground">Access level</p>
              <p className="font-medium">
                {ACCESS_ROLE_LABELS[d.accessRole] ?? d.accessRole}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-start gap-3 p-4">
            <UserCog className="mt-0.5 size-5 text-muted-foreground" />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Manager</p>
              <p className="truncate font-medium">{d.managerName ?? "—"}</p>
              {d.managerEmail && (
                <p className="truncate text-xs text-muted-foreground">
                  {d.managerEmail}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-start gap-3 p-4">
            <Boxes className="mt-0.5 size-5 text-muted-foreground" />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Coordinator</p>
              <p className="truncate font-medium">{d.coordinatorName ?? "—"}</p>
              {d.coordinatorEmail && (
                <p className="truncate text-xs text-muted-foreground">
                  {d.coordinatorEmail}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-start gap-3 p-4">
            <Warehouse className="mt-0.5 size-5 text-muted-foreground" />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Store</p>
              {d.warehouseId ? (
                <Link
                  href={`/stock/warehouses/${d.warehouseId}`}
                  className="truncate font-medium text-primary hover:underline"
                >
                  {d.warehouseName}
                </Link>
              ) : (
                <p className="font-medium">—</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Team roster */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Users className="size-4 text-muted-foreground" />
            Team ({d.members.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {d.members.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              No members yet. Add people to this department from{" "}
              <Link href="/settings/users" className="text-primary hover:underline">
                Users
              </Link>{" "}
              or by editing this department.
            </p>
          ) : (
            <ul className="divide-y">
              {d.members.map((m) => {
                const isManager = m.id === d.managerId;
                const isCoordinator = m.id === d.coordinatorId;
                return (
                  <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                    <UserAvatar name={m.name} className="size-9" />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 font-medium">
                        <span className="truncate">{m.name}</span>
                        {isManager && (
                          <Badge variant="outline" className="text-[10px] text-primary">
                            Manager
                          </Badge>
                        )}
                        {isCoordinator && (
                          <Badge variant="outline" className="text-[10px] text-primary">
                            Coordinator
                          </Badge>
                        )}
                      </p>
                      <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                        <Mail className="size-3" /> {m.email}
                      </p>
                    </div>
                    <Badge variant="secondary">{roleLabel(m.role)}</Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={<>Delete {d.name}?</>}
        description="Members keep their accounts — they just lose this department link. This can't be undone."
        onConfirm={async () => {
          await del.mutateAsync(d.id);
          router.push("/settings/departments");
        }}
      />
    </div>
  );
}
