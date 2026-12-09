import { PageHeader } from "@/components/page-header";
import { FaultCodeForm } from "@/modules/dms/fault-codes/fault-code-form";

export const metadata = { title: "Edit Fault Code · Seeka Motor" };

export default async function EditFaultCodePage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return (
    <>
      <PageHeader title="Edit Fault Code" subtitle="Update diagnostic code" />
      <FaultCodeForm faultCodeId={id} />
    </>
  );
}
