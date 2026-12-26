import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { DealerReturnForm } from "@/features/distribution/dealer-return-form";

export const metadata = { title: "Dealer Return · Seeka Motor" };

export default function NewDealerReturnPage() {
  return (
    <>
      <Link
        href="/stock/item-requests?tab=returns"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Distribution · Returns
      </Link>
      <PageHeader
        title="Return / replacement"
        subtitle="Take stock back from a dealer or distributor — excess, damaged, wrong item, or for replacement. Stock / Admin then scraps or replaces each."
      />
      <Suspense>
        <DealerReturnForm />
      </Suspense>
    </>
  );
}
