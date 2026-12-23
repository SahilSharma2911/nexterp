"use client";

import { useState } from "react";
import Link from "next/link";
import { Pencil, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ACCESS_ROLE_LABELS } from "./schema";
import { useDepartments, useDeleteDepartment } from "./queries";

export function DepartmentsList() {
  const { data, isLoading } = useDepartments({ page: 1, limit: 100, sort: "name", q: "" });
  const del = useDeleteDepartment();
  const [toDelete, setToDelete] = useState<{ id: string; name: string } | null>(null);

  if (isLoading) return <Skeleton className="h-48 w-full" />;
  const rows = data?.rows ?? [];

  if (rows.length === 0) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          No departments yet. Create one to group a team under a manager.
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th className="p-3 text-left font-medium">Department</th>
                  <th className="p-3 text-left font-medium">Access</th>
                  <th className="p-3 text-left font-medium">Manager</th>
                  <th className="p-3 text-left font-medium">Store</th>
                  <th className="p-3 text-right font-medium">Members</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.id} className="border-b last:border-0">
                    <td className="p-3">
                      <Link
                        href={`/settings/departments/${d.id}/edit`}
                        className="font-medium text-primary hover:underline"
                      >
                        {d.name}
                      </Link>
                      {d.disabled && (
                        <Badge variant="secondary" className="ml-2">Disabled</Badge>
                      )}
                    </td>
                    <td className="p-3">{ACCESS_ROLE_LABELS[d.accessRole] ?? d.accessRole}</td>
                    <td className="p-3 text-muted-foreground">{d.managerName ?? "—"}</td>
                    <td className="p-3 text-muted-foreground">{d.warehouseName ?? "—"}</td>
                    <td className="p-3 text-right tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Users className="size-3.5 text-muted-foreground" />
                        {d.memberCount}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex justify-end gap-1">
                        <Button asChild variant="ghost" size="icon" className="size-8">
                          <Link href={`/settings/departments/${d.id}/edit`}>
                            <Pencil className="size-4" />
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 text-destructive"
                          onClick={() => setToDelete({ id: d.id, name: d.name })}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={<>Delete {toDelete?.name}?</>}
        description="Members keep their accounts — they just lose this department link. This can't be undone."
        onConfirm={async () => {
          if (toDelete) await del.mutateAsync(toDelete.id);
          setToDelete(null);
        }}
      />
    </>
  );
}
