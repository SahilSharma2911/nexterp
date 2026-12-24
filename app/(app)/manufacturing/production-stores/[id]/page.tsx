import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Boxes,
  Crown,
  Factory,
  PackagePlus,
  UserCog,
  Users,
  Warehouse,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";
import { getSession } from "@/lib/auth";
import { productionStoreDetail } from "@/lib/services/production-stores";
import { ACCESS_ROLE_LABELS } from "@/features/departments/schema";

export const metadata = { title: "Production Team · Seeka Motor" };
export const dynamic = "force-dynamic";

// Matches the "My Department" people cards — avatar, name, email, role badge.
function PersonRow({
  name,
  email,
  tag,
  Icon,
}: {
  name: string | null;
  email: string | null;
  tag?: string;
  Icon?: typeof Crown;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-card p-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
        {initials(name ?? "")}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm font-medium">
          {Icon && <Icon className="size-3.5 text-muted-foreground" />}
          {name ?? "—"}
        </p>
        {email && <p className="truncate text-xs text-muted-foreground">{email}</p>}
      </div>
      {tag && (
        <Badge variant="secondary" className="shrink-0 text-xs">
          {tag}
        </Badge>
      )}
    </div>
  );
}

const WO_STATUS: Record<string, { label: string; tone: string }> = {
  NOT_STARTED: { label: "Not started", tone: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
  IN_PROGRESS: { label: "In progress", tone: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" },
  COMPLETED: { label: "Completed", tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  CANCELLED: { label: "Cancelled", tone: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
};

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
}

export default async function ProductionStoreDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const session = await getSession();
  const s = await productionStoreDetail(session, id);
  if (!s) notFound();

  const title = s.departmentName ?? s.warehouseName;
  const accessLabel = s.accessRole ? ACCESS_ROLE_LABELS[s.accessRole] ?? s.accessRole : null;
  const manager = s.team.find((m) => m.isManager) ?? null;
  const coordinator = s.team.find((m) => m.isCoordinator) ?? null;
  const otherMembers = s.team.filter((m) => !m.isManager && !m.isCoordinator);

  // Rendered inline (server component) — can't pass icon components to a client
  // <StatCards>. Each tile: icon disc + label + value.
  const stats = [
    { label: "Items on hand", value: String(s.itemCount), Icon: Boxes, chip: "bg-blue-50 text-blue-600 ring-blue-100 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/20" },
    { label: "On-hand value", value: fmtMoney(s.totalValue), Icon: Wallet, chip: "bg-emerald-50 text-emerald-600 ring-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/20" },
    { label: "Allocations in", value: String(s.grants.length), Icon: PackagePlus, chip: "bg-violet-50 text-violet-600 ring-violet-100 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/20" },
    { label: "Work orders", value: String(s.workOrders.length), Icon: Factory, chip: "bg-amber-50 text-amber-600 ring-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/20" },
  ];

  return (
    <div className="space-y-6">
      <Link
        href="/manufacturing/production-stores"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Production Teams
      </Link>

      {/* Banner header — same look as "My Department": team photo (or a gradient
          fallback), icon, name + access badge, meta, and the request action. */}
      <Card className="overflow-hidden">
        {s.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.imageUrl} alt="" className="h-32 w-full object-cover" />
        ) : (
          <div className="h-28 bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 dark:from-slate-800 dark:via-indigo-950 dark:to-slate-900" />
        )}
        <CardContent className="flex flex-wrap items-center gap-4 p-6">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Factory className="size-7" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight">
              {title}
              {accessLabel && <Badge variant="secondary">{accessLabel} access</Badge>}
              <Badge variant="outline">Production team</Badge>
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Users className="size-3.5" /> {s.team.length}{" "}
                {s.team.length === 1 ? "member" : "members"}
              </span>
              <span className="flex items-center gap-1.5">
                <Warehouse className="size-3.5" />
                <Link href={`/stock/warehouses/${s.id}`} className="hover:underline">
                  {s.warehouseName}
                </Link>
              </span>
            </p>
          </div>
          <Link
            href="/manufacturing/allocations/requests/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
          >
            <PackagePlus className="size-4" /> Request materials
          </Link>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((st) => (
          <Card key={st.label}>
            <CardContent className="flex items-center gap-3.5 p-4">
              <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ring-4 ${st.chip}`}>
                <st.Icon className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-muted-foreground">
                  {st.label}
                </p>
                <p className="text-[22px] font-bold leading-tight tabular-nums break-words">
                  {st.value}
                </p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Team leads — manager + coordinator (same cards as My Department). */}
      {(manager || coordinator) && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Team leads</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {manager ? (
              <PersonRow name={manager.name} email={manager.email} tag="Manager" Icon={Crown} />
            ) : (
              <div className="flex items-center rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
                No manager assigned
              </div>
            )}
            {coordinator ? (
              <PersonRow name={coordinator.name} email={coordinator.email} tag="Coordinator" Icon={UserCog} />
            ) : (
              <div className="flex items-center rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
                No coordinator assigned
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Members grid */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Users className="size-4 text-muted-foreground" /> Members · {otherMembers.length}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {otherMembers.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              No other members yet.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {otherMembers.map((m) => (
                <PersonRow
                  key={m.id}
                  name={m.name}
                  email={m.email}
                  tag={ACCESS_ROLE_LABELS[m.role] ?? m.role}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Inventory on hand */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Boxes className="size-4 text-muted-foreground" />
            Inventory on hand
            <span className="font-normal text-muted-foreground">· {s.rows.length} item(s)</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {s.rows.length === 0 ? (
            <p className="flex items-center gap-2 px-6 pb-6 text-sm text-muted-foreground">
              <Boxes className="size-4" /> Empty — nothing has been granted to this
              store yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y bg-muted/40 text-xs text-muted-foreground">
                    <th className="px-6 py-2.5 text-left font-medium">Item</th>
                    <th className="px-4 py-2.5 text-right font-medium">On hand</th>
                    <th className="px-6 py-2.5 text-right font-medium">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {s.rows.map((r) => (
                    <tr key={r.itemId} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-6 py-2.5">
                        <Link
                          href={`/stock/items/${r.itemId}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {r.itemCode}
                        </Link>
                        <span className="text-muted-foreground"> — {r.itemName}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium tabular-nums">
                        {fmtQty(r.onHand)}
                        {r.uom ? ` ${r.uom}` : ""}
                      </td>
                      <td className="px-6 py-2.5 text-right tabular-nums">
                        {fmtMoney(r.stockValue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Two-column: allocations + work orders */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Materials granted to this team */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <PackagePlus className="size-4 text-muted-foreground" />
              Allocated to this team
              <span className="font-normal text-muted-foreground">· {s.grants.length}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {s.grants.length === 0 ? (
              <p className="px-6 pb-6 text-sm text-muted-foreground">
                No materials granted yet. Raise a &ldquo;For production&rdquo;
                request targeting this store.
              </p>
            ) : (
              <ul className="divide-y">
                {s.grants.map((g) => (
                  <li key={g.id} className="px-6 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/stock/item-requests/${g.id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {g.name}
                      </Link>
                      <Badge variant="secondary" className="shrink-0">{g.status}</Badge>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {g.lines.map((l, i) => (
                        <span
                          key={i}
                          className="rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground"
                        >
                          {l.itemCode} ×{fmtQty(l.qty)}
                        </span>
                      ))}
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {g.fromWarehouse ? `From ${g.fromWarehouse} · ` : ""}
                      {fmtDateTime(g.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Work orders built from this store */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Factory className="size-4 text-muted-foreground" />
              Work orders built here
              <span className="font-normal text-muted-foreground">· {s.workOrders.length}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {s.workOrders.length === 0 ? (
              <p className="px-6 pb-6 text-sm text-muted-foreground">
                No work orders built from this store yet. A Work Order with this as
                its production store will appear here.
              </p>
            ) : (
              <ul className="divide-y">
                {s.workOrders.map((w) => {
                  const st = WO_STATUS[w.status] ?? { label: w.status, tone: "bg-muted text-muted-foreground" };
                  return (
                    <li key={w.id} className="px-6 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          href={`/manufacturing/work-order/${w.id}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {w.name}
                        </Link>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${st.tone}`}>
                          {st.label}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm">
                        {w.product}
                        <span className="text-muted-foreground"> · {w.bomName}</span>
                      </p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Qty {fmtQty(w.qty)} · produced {fmtQty(w.producedQty)}
                        {w.rejectedQty > 0 && (
                          <span className="text-rose-600"> · {fmtQty(w.rejectedQty)} rejected</span>
                        )}{" "}
                        · {fmtDateTime(w.createdAt)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
