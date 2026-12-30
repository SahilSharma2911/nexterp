import { PageHeader } from "@/components/page-header";
import { SalespeopleView } from "@/modules/crm/salespeople/salespeople-view";

export const metadata = { title: "Salespeople · Seeka CRM" };
export const dynamic = "force-dynamic";

export default function SalespeoplePage() {
  return (
    <>
      <PageHeader title="Salespeople" subtitle="Every sales executive across the network and how they're doing — open one for the full picture" />
      <SalespeopleView />
    </>
  );
}
