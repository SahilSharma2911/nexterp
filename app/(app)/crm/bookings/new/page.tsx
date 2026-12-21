import { PageHeader } from "@/components/page-header";
import { NewBookingForm } from "@/modules/crm/sales/new-booking-form";

export const metadata = { title: "New Booking · Seeka CRM" };

export const dynamic = "force-dynamic";

export default function NewBookingPage() {
  return (
    <>
      <PageHeader
        title="New Booking"
        subtitle="Record a customer's booking (commercial intent to buy)"
      />
      <NewBookingForm />
    </>
  );
}
