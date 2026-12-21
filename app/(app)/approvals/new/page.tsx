import { PageHeader } from "@/components/page-header";
import { NewRequestForm } from "@/features/approvals/new-request-form";

export const metadata = { title: "New Request · Seeka Motor" };
export const dynamic = "force-dynamic";

export default function NewRequestPage() {
  return (
    <>
      <PageHeader
        title="New request"
        subtitle="Ask the team that has access to create or do something for you"
      />
      <NewRequestForm />
    </>
  );
}
