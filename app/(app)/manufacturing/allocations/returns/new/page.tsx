import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ReturnForm } from "@/features/allocations/return-form";

export const metadata = { title: "Return Materials · Seeka Motor" };

export default function NewReturnPage() {
  return (
    <>
      <Link
        href="/manufacturing/allocations"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Distribution
      </Link>
      <PageHeader
        title="Return / replacement"
        subtitle="Send materials back out of a team's store — excess, damaged, wrong item, or for replacement. Stock / Admin then scraps or replaces each."
      />
      <ReturnForm />
    </>
  );
}
