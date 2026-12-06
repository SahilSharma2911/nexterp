import { prisma } from "@/lib/prisma";

// Resolve stock-ledger vouchers (type + name) to their document URLs so a
// ledger row can link straight to its source. One query per voucher type.
export async function voucherHrefs(
  rows: { voucherType: string; voucherNo: string }[],
): Promise<Map<string, string>> {
  const namesByType = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!namesByType.has(r.voucherType)) namesByType.set(r.voucherType, new Set());
    namesByType.get(r.voucherType)!.add(r.voucherNo);
  }
  const names = (t: string) => Array.from(namesByType.get(t) ?? []);
  // A purchase return is posted as "<receipt name>-RET" against its receipt.
  const retName = (n: string) => n.replace(/-RET$/, "");
  const href = new Map<string, string>();
  const [ses, prs, rets, dns, srs] = await Promise.all([
    names("Stock Entry").length
      ? prisma.stockEntry.findMany({ where: { name: { in: names("Stock Entry") } }, select: { id: true, name: true } })
      : [],
    names("Purchase Receipt").length
      ? prisma.purchaseReceipt.findMany({ where: { name: { in: names("Purchase Receipt") } }, select: { id: true, name: true } })
      : [],
    names("Purchase Return").length
      ? prisma.purchaseReceipt.findMany({ where: { name: { in: names("Purchase Return").map(retName) } }, select: { id: true, name: true } })
      : [],
    names("Delivery Note").length
      ? prisma.deliveryNote.findMany({ where: { name: { in: names("Delivery Note") } }, select: { id: true, name: true } })
      : [],
    names("Stock Reconciliation").length
      ? prisma.stockReconciliation.findMany({ where: { name: { in: names("Stock Reconciliation") } }, select: { id: true, name: true } })
      : [],
  ]);
  ses.forEach((d) => href.set(`Stock Entry|${d.name}`, `/stock/stock-entry/${d.id}`));
  prs.forEach((d) => href.set(`Purchase Receipt|${d.name}`, `/buying/purchase-receipt/${d.id}`));
  rets.forEach((d) => href.set(`Purchase Return|${d.name}-RET`, `/buying/purchase-receipt/${d.id}`));
  dns.forEach((d) => href.set(`Delivery Note|${d.name}`, `/selling/delivery-note/${d.id}`));
  srs.forEach((d) => href.set(`Stock Reconciliation|${d.name}`, `/stock/reconciliation/${d.id}`));
  return href;
}
