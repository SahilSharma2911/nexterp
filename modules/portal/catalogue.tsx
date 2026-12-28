import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { fmtMoney } from "@/lib/format";
import type { ItemListItem } from "@/features/items/schema";

// Shared catalogue card + section used by the portal's Vehicles and
// Spare-Parts pages. Stock quantities are intentionally hidden from dealers —
// only an In-stock / Out-of-stock status is shown.
export function PartCard({ r, Icon }: { r: ItemListItem; Icon: LucideIcon }) {
  const inStock = r.onHand > 0;
  // Dealer-facing price only — never the internal cost (valuationRate).
  const price =
    r.dealerPrice > 0 ? r.dealerPrice : r.customerPrice > 0 ? r.customerPrice : null;
  return (
    <Link
      href={`/portal/parts/${r.id}`}
      className="group flex flex-col overflow-hidden rounded-xl border bg-card transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg"
    >
      <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-muted/40">
        {r.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={r.imageUrl}
            alt={r.itemName}
            loading="lazy"
            className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <Icon className="size-12 text-muted-foreground/30" />
        )}
        <span
          className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-medium backdrop-blur ${
            inStock
              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
              : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
          }`}
        >
          {inStock ? "In stock" : "Out of stock"}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-0.5 p-3">
        <div className="font-mono text-[11px] text-muted-foreground">{r.itemCode}</div>
        <div className="line-clamp-2 text-sm font-semibold leading-snug">{r.itemName}</div>
        {r.brand && <div className="text-xs text-muted-foreground">{r.brand}</div>}
        <div className="mt-auto pt-2 text-sm font-bold tabular-nums">
          {price != null ? (
            fmtMoney(price)
          ) : (
            <span className="font-normal text-muted-foreground">On request</span>
          )}
        </div>
      </div>
    </Link>
  );
}

export function Section({
  title,
  subtitle,
  rows,
  Icon,
}: {
  title: string;
  subtitle: string;
  rows: ItemListItem[];
  Icon: LucideIcon;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-baseline gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <Icon className="size-4 text-muted-foreground" /> {title}
          <span className="font-normal text-muted-foreground">· {rows.length}</span>
        </h2>
        <span className="text-xs text-muted-foreground">{subtitle}</span>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
          Nothing in this catalogue yet.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {rows.map((r) => (
            <PartCard key={r.id} r={r} Icon={Icon} />
          ))}
        </div>
      )}
    </section>
  );
}
