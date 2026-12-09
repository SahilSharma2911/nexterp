import { PageHeader } from "@/components/page-header";
import { BookingFulfilmentView } from "@/modules/crm/fulfilment/booking-fulfilment";
export const metadata = { title: "Booking · Seeka CRM" };
export const dynamic = "force-dynamic";
export default async function BookingDetailPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return (<><PageHeader title="Booking" subtitle="Fulfilment & delivery visibility" /><BookingFulfilmentView bookingId={id} /></>);
}
