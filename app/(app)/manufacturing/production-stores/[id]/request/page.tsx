import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { getSession } from "@/lib/auth";
import { productionStoreDetail } from "@/lib/services/production-stores";
import { RequestMaterialsForm } from "@/features/production-stores/request-materials-form";

export const metadata = { title: "Request Materials · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function RequestMaterialsPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const session = await getSession();
  // Reuses the same scope guard — you can only request for a store you can see.
  const s = await productionStoreDetail(session, id);
  if (!s) notFound();

  return (
    <>
      <div className="mb-4">
        <Link
          href={`/manufacturing/production-stores/${id}`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> {s.departmentName ?? s.warehouseName}
        </Link>
      </div>
      <PageHeader
        title="Request materials"
        subtitle="Ask for stock to be allocated to your production store"
      />
      <RequestMaterialsForm storeId={s.id} storeName={s.departmentName ?? s.warehouseName} />
    </>
  );
}
