import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { DuplicatesView } from "@/modules/crm/customers/duplicates-view";

export const metadata = { title: "Duplicate Customers · Seeka CRM" };
export const dynamic = "force-dynamic";

export default function DuplicatesPage() {
  return (
    <>
      <Link
        href="/crm/customers"
        className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" /> Customers
      </Link>
      <PageHeader
        title="Duplicate customers"
        subtitle="Possible duplicates across the network — merge them (all history is kept) or mark them as different people"
      />
      <DuplicatesView />
    </>
  );
}
