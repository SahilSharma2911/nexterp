import { PlanDetail } from "@/features/production-plans/plan-detail";

export const metadata = { title: "Production Plan · Seeka Motor" };

export default async function PlanDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return <PlanDetail planId={id} />;
}
