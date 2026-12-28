import { notFound } from "next/navigation";
import { getSession } from "@/lib/auth";
import { sessionCanWrite } from "@/lib/permissions";
import { getWarrantyPlanDetail } from "@/lib/services/warranty-plans";
import { PlanDetail } from "@/modules/dms/warranty-plans/plan-detail";

export const metadata = { title: "Warranty Plan · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function WarrantyPlanDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const [plan, session] = await Promise.all([getWarrantyPlanDetail(id), getSession()]);
  if (!plan) notFound();
  const canWrite = !!session && sessionCanWrite(session, "dms");
  return <PlanDetail p={plan} canWrite={canWrite} />;
}
