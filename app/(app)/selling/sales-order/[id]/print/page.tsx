import { notFound } from "next/navigation";
import { getSalesOrderForPrint } from "@/lib/services/sales-order";
import { SalesOrderPrintSheet } from "@/features/sales-order/sales-order-print-sheet";

export const metadata = { title: "Sales Order · Print · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function SalesOrderPrintPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const so = await getSalesOrderForPrint(id);
  if (!so) notFound();
  return <SalesOrderPrintSheet id={id} so={so} />;
}
