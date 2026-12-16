import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { DispositionForm } from "@/features/rejections/disposition-form";

export const metadata = { title: "Dispose Damaged Stock · Seeka Motor" };
export const dynamic = "force-dynamic";

export default function DisposePage() {
  return (
    <>
      <PageHeader
        title="Scrap or restore"
        subtitle="Decide what happens to damaged stock"
      />
      {/* useSearchParams needs a Suspense boundary */}
      <Suspense>
        <DispositionForm />
      </Suspense>
    </>
  );
}
