import { redirect } from "next/navigation";
import Link from "next/link";
import { Wrench, Car, Package } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { listItems } from "@/lib/services/items";
import { SPARE_PART_GROUP, ACCESSORY_GROUP } from "@/features/items/item-groups";
import { PageHeader } from "@/components/page-header";
import { fmtMoney } from "@/lib/format";
import type { ItemListItem } from "@/features/items/schema";

export const metadata = { title: "Catalogue · Seeka Motor" };
export const dynamic = "force-dynamic";

const LIST = { page: 1, limit: 500, search: "", sort: "" };

function PartCard({ r, Icon }: { r: ItemListItem; Icon: LucideIcon }) {
  const inStock = r.onHand > 0;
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
          {inStock ? `${r.onHand} ${r.stockUom}` : "Out of stock"}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-0.5 p-3">
        <div className="font-mono text-[11px] text-muted-foreground">{r.itemCode}</div>
        <div className="line-clamp-2 text-sm font-semibold leading-snug">{r.itemName}</div>
        {r.brand && <div className="text-xs text-muted-foreground">{r.brand}</div>}
        <div className="mt-auto pt-2 text-sm font-bold tabular-nums">{fmtMoney(r.valuationRate)}</div>
      </div>
    </Link>
  );
}

function Section({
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

export default async function PortalPartsPage() {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const [products, parts, accessories] = await Promise.all([
    listItems(LIST, { operationalType: "FINISHED_GOOD" }),
    listItems(LIST, { group: SPARE_PART_GROUP }),
    listItems(LIST, { group: ACCESSORY_GROUP }),
  ]);

  return (
    <>
      <PageHeader
        title="Catalogue"
        subtitle="Browse finished vehicles, spare parts and accessories — tap any item for details and to request it"
      />
      <div className="space-y-6">
        <Section
          title="Finished Products"
          subtitle="Complete, ready-to-sell EVs"
          rows={products.rows}
          Icon={Car}
        />
        <Section
          title="Spare Parts"
          subtitle="Replaceable parts for service"
          rows={parts.rows}
          Icon={Wrench}
        />
        <Section
          title="Accessories"
          subtitle="Add-ons and extras"
          rows={accessories.rows}
          Icon={Package}
        />
      </div>
    </>
  );
}
