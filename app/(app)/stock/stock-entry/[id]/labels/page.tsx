import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { BarcodeLabelSheet, type LabelSpec } from "@/components/barcode-label-sheet";
import { getStockEntry } from "@/lib/services/stock-entry";
import { entityBarcode } from "@/lib/entity-barcode";

export const metadata = { title: "Unit Labels · Seeka Motor" };
export const dynamic = "force-dynamic";

function splitSerials(s: string | null): string[] {
  return (s ?? "")
    .split(/[\n,]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

// Printable per-unit barcode labels for everything received on one stock entry:
// one label per serial for serial-tracked items, one per lot for batch items.
export default async function StockEntryLabelsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const e = await getStockEntry(id);
  if (!e) notFound();

  // One unique barcode per UNIT received — for every item:
  //  • serial  → the unit's own serial barcode
  //  • batch   → lot barcode + unit index within the lot
  //  • plain   → item code + this receipt + unit index (unique, scannable)
  const pad = (i: number) => String(i).padStart(3, "0");
  const labels: LabelSpec[] = [];
  for (const it of e.items) {
    const qty = Math.max(0, Math.round(it.qty));
    const serials = splitSerials(it.serials);
    if (serials.length) {
      for (const s of serials) {
        labels.push({
          title: it.itemName,
          subtitle: s,
          code: entityBarcode(it.itemCode, s),
          footer: "Serial",
        });
      }
    } else if (it.batchNo) {
      const base = entityBarcode(it.itemCode, it.batchNo);
      for (let i = 1; i <= qty; i++) {
        labels.push({
          title: it.itemName,
          subtitle: `${it.batchNo} · unit ${i}/${qty}`,
          code: `${base}-${pad(i)}`,
          footer: "Batch unit",
        });
      }
    } else {
      for (let i = 1; i <= qty; i++) {
        labels.push({
          title: it.itemName,
          subtitle: `Unit ${i}/${qty}`,
          code: `${it.itemCode}-${e.name}-${pad(i)}`,
          footer: "Unit",
        });
      }
    }
  }

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Unit labels"
          subtitle={`Per-unit barcodes received on ${e.name}`}
        />
      </div>
      {labels.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          No batch- or serial-tracked units on this entry — nothing to label.
        </p>
      ) : (
        <BarcodeLabelSheet
          labels={labels}
          backHref={`/stock/stock-entry/${id}`}
          copiesLabel="Copies per unit"
          intro={`${labels.length} unit label${labels.length === 1 ? "" : "s"} from ${e.name}. Serial units are unique — one each; raise copies to reprint.`}
        />
      )}
    </>
  );
}
