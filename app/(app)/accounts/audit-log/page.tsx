import { listAuditLog } from "@/lib/services/audit-log";
import { PageHeader } from "@/components/page-header";
import { AuditLogTable } from "./columns";

export const metadata = { title: "Audit Log · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function AuditLogPage() {
  const rows = await listAuditLog({ limit: 300 });
  return (
    <>
      <PageHeader
        title="Audit Log"
        subtitle="Governance trail — who approved, rejected, suspended or cancelled which document, and why"
      />
      <AuditLogTable data={rows} />
    </>
  );
}
