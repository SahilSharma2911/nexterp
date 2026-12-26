import Link from "next/link";
import { redirect } from "next/navigation";
import { Boxes, Factory, Users, Warehouse } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { fmtMoney } from "@/lib/format";
import { getSession } from "@/lib/auth";
import {
  listProductionStores,
  isScopedProductionUser,
} from "@/lib/services/production-stores";

export const metadata = { title: "Production Teams · Seeka Motor" };
export const dynamic = "force-dynamic";

// What each production team holds. Materials are granted into a production store
// via an approved "For production" request, and Work Orders build only from it.
// Admin/Director see every store; a production-team user sees only their own.
export default async function ProductionStoresPage() {
  const session = await getSession();
  const stores = await listProductionStores(session);
  const scoped = await isScopedProductionUser(session);

  // A production login with exactly one team: skip the card list — open their
  // team straight away ("My Production").
  if (scoped && stores.length === 1) {
    redirect(`/manufacturing/production-stores/${stores[0].id}`);
  }

  return (
    <>
      <PageHeader
        title="Production Teams"
        subtitle={
          scoped
            ? "Stock your production team currently holds"
            : "Each production team and the stock granted to it before a build"
        }
      />

      {stores.length === 0 ? (
        <Card>
          <CardContent className="space-y-3 p-6 text-sm text-muted-foreground">
            <p>
              No production team yet. Create a department with access level{" "}
              <span className="font-medium">Production</span> — it automatically
              gets its own store to hold granted materials.
            </p>
            <Link
              href="/settings/departments/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Create a production team
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stores.map((s) => (
            <Link
              key={s.id}
              href={`/manufacturing/production-stores/${s.id}`}
              className="group"
            >
              <Card className="h-full overflow-hidden pt-0 transition-shadow group-hover:shadow-md">
                {/* Banner — this is a production team (department); the WIP
                    warehouse is just the store it owns. */}
                <div className="relative flex h-24 items-center justify-center rounded-t-xl bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 dark:from-slate-800 dark:via-indigo-950 dark:to-slate-900">
                  <Factory className="size-8 text-foreground/30" />
                </div>

                <CardContent className="space-y-3 p-4">
                  <div>
                    <h3 className="truncate font-semibold group-hover:text-primary">
                      {s.departmentName ?? s.warehouseName}
                    </h3>
                    <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                      <Warehouse className="size-3 shrink-0" />
                      {s.warehouseName}
                    </p>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    {s.itemCount} item{s.itemCount === 1 ? "" : "s"} ·{" "}
                    <span className="font-medium text-foreground">
                      {fmtMoney(s.totalValue)}
                    </span>
                  </p>

                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Users className="size-4 shrink-0" />
                    <span className="truncate">
                      {s.managerName ? `${s.managerName} +` : ""}{" "}
                      {s.team.length} member{s.team.length === 1 ? "" : "s"}
                    </span>
                  </div>

                  {s.itemCount === 0 && (
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground/70">
                      <Boxes className="size-3.5" /> Nothing granted yet
                    </p>
                  )}
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
