import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Building2, Store } from "lucide-react";
import { getDealerAllocation } from "@/lib/services/dealer-stock";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";

export const metadata = { title: "Allocation · Seeka Motor" };
export const dynamic = "force-dynamic";

function initials(name: string | null) {
  if (!name) return "—";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

// One end of the movement — a warehouse chip (company or dealer).
function WhChip({
  icon: Icon,
  label,
  name,
  highlight,
}: {
  icon: typeof Store;
  label: string;
  name: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={
        "flex min-w-0 items-center gap-2 rounded-lg border px-3 py-2 " +
        (highlight ? "border-primary/30 bg-primary/5" : "bg-muted/30")
      }
    >
      <Icon className={"size-4 shrink-0 " + (highlight ? "text-primary" : "text-muted-foreground")} />
      <div className="min-w-0">
        <p className="text-[11px] text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-medium">{name}</p>
      </div>
    </div>
  );
}

export default async function AllocationDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const a = await getDealerAllocation(id);
  if (!a) notFound();
  const allocate = a.direction === "ALLOCATE";
  const company = a.counterparty ?? "Company";
  const dealerWh = a.dealerWarehouse ?? "Dealer warehouse";
  // Allocate: company -> dealer. Return: dealer -> company.
  const fromName = allocate ? company : dealerWh;
  const toName = allocate ? dealerWh : company;

  return (
    <div className="space-y-6">
      <Link
        href="/stock/allocation"
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" /> Allocation
      </Link>

      {/* Dealer cover hero — same look as the dealer's own detail page. */}
      <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="h-28">
          {a.dealerBannerUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={a.dealerBannerUrl} alt="" className="size-full object-cover" />
          ) : (
            <div className="size-full bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 dark:from-slate-800 dark:via-indigo-950 dark:to-slate-900" />
          )}
        </div>
        <div className="-mt-10 flex flex-col gap-4 px-6 pb-4 sm:flex-row sm:items-end">
          <span className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border bg-background text-xl font-bold text-primary shadow-md ring-4 ring-background">
            {a.dealerLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.dealerLogoUrl} alt="" className="size-full object-cover" />
            ) : (
              initials(a.dealerName)
            )}
          </span>
          <div className="min-w-0 flex-1 pb-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className={
                  allocate
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                }
              >
                {allocate ? "Allocated to" : "Returned from"}
              </Badge>
              <span className="font-mono text-xs text-muted-foreground">{a.ref}</span>
              <span className="text-xs text-muted-foreground">· {fmtDateTime(a.at)}</span>
            </div>
            <h1 className="mt-1 truncate text-2xl font-bold tracking-tight sm:text-3xl">
              {a.dealerId ? (
                <Link href={`/dms/dealers/${a.dealerId}`} className="hover:underline">
                  {a.dealerName}
                </Link>
              ) : (
                (a.dealerName ?? "—")
              )}
            </h1>
          </div>
          <div className="flex items-center gap-8 pb-1">
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Total value</p>
              <p className="text-2xl font-bold tabular-nums">{fmtMoney(a.totalValue)}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Quantity</p>
              <p className="text-2xl font-bold tabular-nums">{fmtQty(a.totalQty)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Movement flow + status + action */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <WhChip icon={allocate ? Building2 : Store} label="From" name={fromName} />
          <ArrowRight className="size-5 shrink-0 text-muted-foreground" />
          <WhChip
            icon={allocate ? Store : Building2}
            label="To"
            name={toName}
            highlight
          />
          <div className="ml-auto flex items-center gap-4">
            <div className="text-right">
              <p className="text-[11px] text-muted-foreground">Status</p>
              <p className="text-sm font-medium">{a.status}</p>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href={`/stock/stock-entry/${a.id}`}>View stock entry</Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      {a.remarks && (
        <p className="rounded-lg border bg-muted/20 px-4 py-2 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">Remarks:</span> {a.remarks}
        </p>
      )}

      {/* Items */}
      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Item</th>
                <th className="p-3 text-right font-medium">Qty</th>
                <th className="p-3 text-right font-medium">Rate</th>
                <th className="p-3 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {a.lines.map((l) => (
                <tr key={l.itemId} className="border-b last:border-0">
                  <td className="p-3">
                    <Link href={`/stock/items/${l.itemId}`} className="font-mono text-xs text-primary hover:underline">
                      {l.itemCode}
                    </Link>
                    <span className="ml-2 text-muted-foreground">{l.itemName}</span>
                  </td>
                  <td className="p-3 text-right tabular-nums">{fmtQty(l.qty)} {l.uom}</td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">{fmtMoney(l.rate)}</td>
                  <td className="p-3 text-right tabular-nums">{fmtMoney(l.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
