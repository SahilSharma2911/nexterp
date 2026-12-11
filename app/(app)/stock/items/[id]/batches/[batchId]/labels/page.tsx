import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import {
  BarcodeLabelSheet,
  type LabelSpec,
} from "@/components/barcode-label-sheet";
import { entityBarcode } from "@/lib/entity-barcode";
import { getBatchById } from "@/lib/services/batches";

export const metadata = { title: "Batch Labels · Seeka Motor" };
export const dynamic = "force-dynamic";

// Printable per-unit barcode labels for one lot — one label per unit on hand,
// using the same lot-barcode + index formula shown on the batch detail page.
export default async function ItemBatchLabelsPage({
  params,
}: {
  params: Promise<{ id: string; batchId: string }>;
}) {
  const { id, batchId } = await params;
  const b = await getBatchById(batchId);
  if (!b) notFound();

  const n = Math.round(b.onHand);
  const base = entityBarcode(b.itemCode, b.batchNo);
  const labels: LabelSpec[] = Array.from({ length: n }, (_, i) => ({
    title: b.itemName,
    subtitle: `${b.batchNo} · unit ${i + 1}/${n}`,
    code: `${base}-${String(i + 1).padStart(3, "0")}`,
    footer: b.itemCode,
  }));

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Batch labels"
          subtitle={`Barcode per unit · ${b.itemName} · lot ${b.batchNo}`}
        />
      </div>
      {labels.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          No units in stock for this lot.
        </p>
      ) : (
        <BarcodeLabelSheet
          labels={labels}
          backHref={`/stock/items/${id}/batches/${batchId}`}
          copiesLabel="Copies per unit"
          intro={`${labels.length} unit${labels.length === 1 ? "" : "s"} in lot ${b.batchNo}. Each label is unique.`}
        />
      )}
    </>
  );
}
