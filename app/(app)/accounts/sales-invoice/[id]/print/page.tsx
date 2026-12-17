import { InvoicePrintSheet } from "@/features/sales-invoice/invoice-print-sheet";

export const metadata = { title: "Invoice · Print · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function SalesInvoicePrintPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return <InvoicePrintSheet id={id} />;
}
