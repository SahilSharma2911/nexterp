import { notFound } from "next/navigation";
import { getPurchaseOrderForPrint } from "@/lib/services/purchase-order";
import { PoPrintSheet } from "@/features/purchase-order/po-print-sheet";

export const metadata = { title: "Purchase Order · Print · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PoPrintPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const po = await getPurchaseOrderForPrint(id);
  if (!po) notFound();
  return <PoPrintSheet id={id} po={po} />;
}
