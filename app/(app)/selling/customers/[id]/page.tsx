import { CustomerDetail } from "@/features/customers/customer-detail";

export const metadata = { title: "Customer · Seeka Motor" };

export default async function CustomerDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return <CustomerDetail customerId={id} />;
}
