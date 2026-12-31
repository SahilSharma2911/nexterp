import { PageHeader } from "@/components/page-header";
import { EditBookingForm } from "@/modules/crm/fulfilment/edit-booking";
export const metadata = { title: "Edit Booking · Seeka CRM" };
export const dynamic = "force-dynamic";
export default async function EditBookingPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ back?: string }> }) {
  const { id } = await props.params;
  const { back } = await props.searchParams;
  // Only same-app CRM paths (booking page / Customer 360) — never an outside URL.
  const backHref = back && back.startsWith("/crm/") && !back.startsWith("//") ? back : `/crm/bookings/${id}`;
  return (<><PageHeader title="Edit booking" subtitle="Expected delivery date and notes" /><EditBookingForm bookingId={id} backHref={backHref} /></>);
}
