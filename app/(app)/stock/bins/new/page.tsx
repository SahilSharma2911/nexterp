import { PageHeader } from "@/components/page-header";
import { StorageBinForm } from "@/features/storage-bins/storage-bin-form";

export const metadata = { title: "New Bin · Seeka Motor" };

export default async function NewBinPage(props: {
  searchParams: Promise<{ rackId?: string }>;
}) {
  const { rackId } = await props.searchParams;
  return (
    <>
      <PageHeader title="New Bin" subtitle="Add a storage bin to a rack" />
      <StorageBinForm defaultRackId={rackId} />
    </>
  );
}
