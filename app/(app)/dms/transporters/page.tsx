import { PageHeader } from "@/components/page-header";
import { TransportersManager } from "@/modules/dms/transporters/transporters-manager";

export const metadata = { title: "Transporters · Seeka Motor" };
export const dynamic = "force-dynamic";

export default function TransportersPage() {
  return (
    <>
      <PageHeader
        title="Transporters"
        subtitle="Saved carriers for vehicle dispatch — pick one at dispatch instead of retyping transporter & truck details"
      />
      <TransportersManager />
    </>
  );
}
