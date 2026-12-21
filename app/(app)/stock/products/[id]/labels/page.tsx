import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { BarcodeLabelSheet, type LabelSpec } from "@/components/barcode-label-sheet";
import { getItemById } from "@/lib/services/items";
import { serialsForItem } from "@/lib/services/serials";

export const metadata = { title: "Unit Labels · Seeka Motor" };
export const dynamic = "force-dynamic";

// Printable barcode label for every unit of one product (its barcoded unit records).
export default async function ProductLabelsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const item = await getItemById(id);
  if (!item) notFound();
  const units = await serialsForItem(id);

  const labels: LabelSpec[] = units.map((u) => ({
    title: item.itemName,
    subtitle: u.serialNo,
    code: u.barcode || u.serialNo,
    footer: u.status,
  }));

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Unit labels"
          subtitle={`Barcode per unit · ${item.itemName}`}
        />
      </div>
      {labels.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          No barcoded units for this product yet.
        </p>
      ) : (
        <BarcodeLabelSheet
          labels={labels}
          backHref={`/stock/products/${id}?tab=serials`}
          copiesLabel="Copies per unit"
          intro={`${labels.length} unit${labels.length === 1 ? "" : "s"} of ${item.itemName}. Each is unique — one label each.`}
        />
      )}
    </>
  );
}
