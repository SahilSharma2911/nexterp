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

// Printable labels for one lot. A batch shares ONE barcode, so every label is
// the same lot barcode — print as many copies as packages you need to sticker.
export default async function ProductBatchLabelsPage({
  params,
}: {
  params: Promise<{ id: string; batchId: string }>;
}) {
  const { id, batchId } = await params;
  const b = await getBatchById(batchId);
  if (!b) notFound();

  const n = Math.round(b.onHand);
  const base = b.barcode || entityBarcode(b.itemCode, b.batchNo);
  // One label definition — the lot barcode — with copies defaulting to the
  // on-hand count so you get one sticker per package out of the box.
  const label: LabelSpec = {
    title: b.itemName,
    subtitle: `Lot ${b.batchNo}`,
    code: base,
    footer: b.itemCode,
  };

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Batch labels"
          subtitle={`One barcode for the whole lot · ${b.itemName} · lot ${b.batchNo}`}
        />
      </div>
      {n <= 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          No stock in this lot.
        </p>
      ) : (
        <BarcodeLabelSheet
          labels={[label]}
          backHref={`/stock/products/${id}/batches/${batchId}`}
          copiesLabel="Copies"
          defaultCopies={n}
          intro={`Lot ${b.batchNo} holds ${n} unit${n === 1 ? "" : "s"}, all sharing the one lot barcode. Printing ${n} copies by default — one per package; change the count if you need fewer.`}
        />
      )}
    </>
  );
}
