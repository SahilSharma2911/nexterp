import { notFound } from "next/navigation";
import { getPurchaseReceiptForPrint } from "@/lib/services/purchase-receipt";
import { ReceiptPrintSheet } from "@/features/purchase-receipt/receipt-print-sheet";

export const metadata = { title: "Goods Receipt Note · Print · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function GrnPrintPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const grn = await getPurchaseReceiptForPrint(id);
  if (!grn) notFound();
  return <ReceiptPrintSheet id={id} grn={grn} />;
}
