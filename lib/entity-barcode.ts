// A globally-unique, scannable barcode for a single batch (lot) or serial unit.
// The item code is globally unique and the batch/serial number is unique per
// item, so "<itemCode>-<local>" is globally unique — scanning it always resolves
// to exactly one batch/serial. Human-readable and Code128-safe.
export function entityBarcode(itemCode: string, local: string): string {
  return `${itemCode}-${local}`.trim();
}
