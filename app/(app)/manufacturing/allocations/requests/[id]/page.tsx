import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ItemRequestDetail } from "@/features/item-requests/item-request-detail";

export const metadata = { title: "Material Request · Seeka Motor" };
export const dynamic = "force-dynamic";

// Manufacturing-scoped view of a material request, so a production team stays
// inside Manufacturing (the /stock/* request + allocation pages are the
// dealer / distributor / customer side of the house).
export default async function ManufacturingRequestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <>
      <Link
        href="/manufacturing/allocations"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Allocations &amp; Requests
      </Link>
      <ItemRequestDetail id={id} />
    </>
  );
}
