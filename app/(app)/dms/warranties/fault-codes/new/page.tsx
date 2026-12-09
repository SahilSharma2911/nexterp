import { PageHeader } from "@/components/page-header";
import { FaultCodeForm } from "@/modules/dms/fault-codes/fault-code-form";

export const metadata = { title: "New Fault Code · Seeka Motor" };

export default function NewFaultCodePage() {
  return (
    <>
      <PageHeader title="New Fault Code" subtitle="Add a diagnostic code" />
      <FaultCodeForm />
    </>
  );
}
