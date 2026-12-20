import { itemByBarcode } from "./items";
import { serialByBarcode } from "./serials";
import { batchByBarcode } from "./batches";

// Unified barcode resolver. A scanned code can be an item code/barcode, a
// per-unit barcode (SerialNo) or a batch/lot barcode — resolve whichever it is
// and return where to jump + a human label. Item first (cheapest), then unit,
// then batch.
export type ScanHit = {
  kind: "item" | "unit" | "batch";
  href: string;
  label: string;
  itemId: string; // the item the code resolves to (for scan-to-add flows)
};

export async function resolveScan(code: string): Promise<ScanHit | null> {
  const c = code.trim();
  if (!c) return null;

  const item = await itemByBarcode(c);
  if (item) {
    return {
      kind: "item",
      href: `/stock/items/${item.id}`,
      label: `${item.itemCode} — ${item.itemName}`,
      itemId: item.id,
    };
  }

  const unit = await serialByBarcode(c);
  if (unit) {
    return {
      kind: "unit",
      href: `/stock/items/${unit.itemId}/units/${unit.id}`,
      label: `Unit ${unit.serialNo} · ${unit.itemCode}`,
      itemId: unit.itemId,
    };
  }

  const batch = await batchByBarcode(c);
  if (batch) {
    return {
      kind: "batch",
      href: `/stock/items/${batch.itemId}/batches/${batch.id}`,
      label: `Batch ${batch.batchNo} · ${batch.itemCode}`,
      itemId: batch.itemId,
    };
  }

  return null;
}
