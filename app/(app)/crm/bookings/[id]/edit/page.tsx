import { PageHeader } from "@/components/page-header";
import { EditBookingForm } from "@/modules/crm/fulfilment/edit-booking";
export const metadata = { title: "Edit Booking · Seeka CRM" };
export const dynamic = "force-dynamic";
export default async function EditBookingPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return (<><PageHeader title="Edit booking" subtitle="Expected delivery date and notes" /><EditBookingForm bookingId={id} /></>);
}
