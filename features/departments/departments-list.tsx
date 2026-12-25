"use client";

import Link from "next/link";
import Image from "next/image";
import { Users, Warehouse, UserCog, Building2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ACCESS_ROLE_LABELS, type DepartmentListItem } from "./schema";
import { useDepartments } from "./queries";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

export function DepartmentsList() {
  const { data, isLoading } = useDepartments({ page: 1, limit: 100, sort: "name", q: "" });

  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-44 w-full" />
        ))}
      </div>
    );
  }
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

  // Group by access level — leadership first (Management, Oversight), then the
  // operational teams. Each level is its own titled section.
  const ORDER = ["ADMIN", "DIRECTOR", "PRODUCTION", "STORE", "RND", "SELLING", "ACCOUNTS", "CRM"];
  const known = new Set(ORDER);
  const groups = ORDER.map((lvl) => ({
    label: ACCESS_ROLE_LABELS[lvl] ?? lvl,
    depts: rows.filter((d) => d.accessRole === lvl),
  })).filter((g) => g.depts.length > 0);
  const others = rows.filter((d) => !known.has(d.accessRole));
  if (others.length) groups.push({ label: "Other", depts: others });

  return (
    <div className="space-y-7">
      {groups.map((g) => (
        <section key={g.label}>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <span className="text-primary">{g.label}</span>
            <span className="text-xs font-normal text-muted-foreground">
              · {g.depts.length} team{g.depts.length === 1 ? "" : "s"}
            </span>
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {g.depts.map((d) => (
              <DeptCard key={d.id} d={d} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function DeptCard({ d }: { d: DepartmentListItem }) {
  return (
    <Link href={`/settings/departments/${d.id}`} className="group">
      <Card className="h-full overflow-hidden pt-0 transition-shadow group-hover:shadow-md">
            {/* Banner — team photo or a tinted fallback with initials. The card's
                default top padding is removed (pt-0) so the banner reaches the
                top edge. */}
            <div className="relative h-24 rounded-t-xl bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 dark:from-slate-800 dark:via-indigo-950 dark:to-slate-900">
              {d.imageUrl ? (
                <Image
                  src={d.imageUrl}
                  alt=""
                  fill
                  sizes="400px"
                  className="object-cover"
                  unoptimized
                />
              ) : (
                <div className="flex h-full items-center justify-center text-2xl font-bold text-foreground/40">
                  {initials(d.name)}
                </div>
              )}
              {d.disabled && (
                <Badge variant="secondary" className="absolute right-2 top-2">
                  Disabled
                </Badge>
              )}
            </div>

            <CardContent className="space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="truncate font-semibold group-hover:text-primary">
                  {d.name}
                </h3>
                <Badge variant="outline" className="shrink-0">
                  {ACCESS_ROLE_LABELS[d.accessRole] ?? d.accessRole}
                </Badge>
              </div>

              <dl className="space-y-1.5 text-sm">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <UserCog className="size-4 shrink-0" />
                  <span className="truncate">
                    {d.managerName ?? "No manager yet"}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Users className="size-4 shrink-0" />
                  <span>
                    {d.memberCount} member{d.memberCount === 1 ? "" : "s"}
                  </span>
                </div>
                {d.warehouseName ? (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Warehouse className="size-4 shrink-0" />
                    <span className="truncate">{d.warehouseName}</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-muted-foreground/60">
                    <Building2 className="size-4 shrink-0" />
                    <span>No store linked</span>
                  </div>
                )}
              </dl>
            </CardContent>
          </Card>
        </Link>
  );
}
