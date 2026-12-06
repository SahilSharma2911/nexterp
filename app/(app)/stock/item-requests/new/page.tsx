import { PageHeader } from "@/components/page-header";
import { ItemRequestForm } from "@/features/item-requests/item-request-form";

export const metadata = { title: "New Item Request · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function NewItemRequestPage() {
  return (
    <>
      <PageHeader
        title="New Item Request"
        subtitle="Ask for stock — it is checked, approved and reserved before it moves"
      />
      <ItemRequestForm />
    </>
  );
}
