import { PageHeader } from "@/components/page-header";
import { ReportDamageForm } from "@/features/rejections/report-damage-form";

export const metadata = { title: "Report Damage · Seeka Motor" };
export const dynamic = "force-dynamic";

export default function ReportDamagePage() {
  return (
    <>
      <PageHeader
        title="Report damage"
        subtitle="Move defective stock out of sellable inventory"
      />
      <ReportDamageForm />
    </>
  );
}
