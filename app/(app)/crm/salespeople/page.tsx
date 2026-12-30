import { PageHeader } from "@/components/page-header";
import { SalespeoplePage } from "@/modules/crm/salespeople/salespeople-page";

export const metadata = { title: "Salespeople · Seeka CRM" };
export const dynamic = "force-dynamic";

export default function Salespeople() {
  return (
    <>
      <PageHeader title="Salespeople" subtitle="Seeka's sales managers and every dealership's sales team — open anyone for the full picture" />
      <SalespeoplePage />
    </>
  );
}
