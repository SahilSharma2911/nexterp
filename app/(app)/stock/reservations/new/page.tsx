import { PageHeader } from "@/components/page-header";
import { ReservationForm } from "@/features/reservations/reservation-form";

export const metadata = { title: "Reserve Stock · Seeka Motor" };

export default function NewReservationPage() {
  return (
    <>
      <PageHeader
        title="Reserve Stock"
        subtitle="Hold available stock for a work or sales order"
      />
      <ReservationForm />
    </>
  );
}
