import { notFound } from "next/navigation";
import { getDeliveryNoteForPrint } from "@/lib/services/delivery-note";
import { DeliveryChallanSheet } from "@/features/delivery-note/delivery-challan-sheet";

export const metadata = { title: "Delivery Challan · Print · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function DeliveryChallanPrintPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const dn = await getDeliveryNoteForPrint(id);
  if (!dn) notFound();
  return <DeliveryChallanSheet id={id} dn={dn} />;
}
