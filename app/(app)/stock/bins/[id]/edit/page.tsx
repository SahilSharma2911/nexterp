import { PageHeader } from "@/components/page-header";
import { StorageBinForm } from "@/features/storage-bins/storage-bin-form";

export const metadata = { title: "Edit Bin · Seeka Motor" };

export default async function EditBinPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return (
    <>
      <PageHeader title="Edit Bin" subtitle="Update the bin" />
      <StorageBinForm binId={id} />
    </>
  );
}
