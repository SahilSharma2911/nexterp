import { PageHeader } from "@/components/page-header";
import { PurchaseOrderForm } from "@/features/purchase-order/purchase-order-form";

export const metadata = { title: "Revise Purchase Order · Seeka Motor" };

export default async function RevisePurchaseOrderPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return (
    <>
      <PageHeader
        title="Revise Purchase Order"
        subtitle="Amend an approved order — a new version is recorded"
      />
      <PurchaseOrderForm orderId={id} mode="revise" />
    </>
  );
}
