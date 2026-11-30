import { SupplierDetail } from "@/features/suppliers/supplier-detail";

export const metadata = { title: "Supplier · Seeka Motor" };

export default async function SupplierDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return <SupplierDetail supplierId={id} />;
}
