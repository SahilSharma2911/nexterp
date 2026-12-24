import { PageHeader } from "@/components/page-header";
import { NewRequestForm } from "@/features/approvals/new-request-form";

export const metadata = { title: "New Request · Seeka Motor" };
export const dynamic = "force-dynamic";

export default function NewRequestPage() {
  return (
    <>
      <PageHeader
        title="New request"
        subtitle="Ask a team or a person to do something for you"
      />
      <NewRequestForm />
    </>
  );
}
