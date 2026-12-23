import { PageHeader } from "@/components/page-header";
import { NewRequestForm } from "@/features/approvals/new-request-form";
import { getSession } from "@/lib/auth";
import { productionStoreOptions } from "@/lib/services/production-stores";

export const metadata = { title: "New Request · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function NewRequestPage() {
  const session = await getSession();
  // Scoped: a production-team user gets only their own store; Admin/Director all.
  const productionStores = await productionStoreOptions(session);
  return (
    <>
      <PageHeader
        title="New request"
        subtitle="Ask the team that has access to create or do something for you"
      />
      <NewRequestForm productionStores={productionStores} />
    </>
  );
}
