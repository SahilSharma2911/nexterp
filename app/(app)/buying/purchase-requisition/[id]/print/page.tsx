import { notFound } from "next/navigation";
import { getRequisitionForPrint } from "@/lib/services/purchase-requisition";
import { RequisitionPrintSheet } from "@/features/purchase-requisition/requisition-print-sheet";

export const metadata = { title: "Material Purchase Request · Print · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function RequisitionPrintPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const req = await getRequisitionForPrint(id);
  if (!req) notFound();
  return <RequisitionPrintSheet id={id} req={req} />;
}
