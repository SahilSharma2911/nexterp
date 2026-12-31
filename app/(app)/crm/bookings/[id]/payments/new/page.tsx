import { PageHeader } from "@/components/page-header";
import { RecordPaymentForm } from "@/modules/crm/fulfilment/record-payment";
export const metadata = { title: "Record Payment · Seeka CRM" };
export const dynamic = "force-dynamic";
export default async function RecordPaymentPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ back?: string }> }) {
  const { id } = await props.params;
  const { back } = await props.searchParams;
  // Only same-app CRM paths (booking page / Customer 360) — never an outside URL.
  const backHref = back && back.startsWith("/crm/") && !back.startsWith("//") ? back : `/crm/bookings/${id}`;
  return (<><PageHeader title="Record payment" subtitle="Money received against a booking, or a refund" /><RecordPaymentForm bookingId={id} backHref={backHref} /></>);
}
