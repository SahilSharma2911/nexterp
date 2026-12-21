import { Suspense } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { ComplaintsView } from "@/modules/crm/complaints/complaints-view";
export const metadata = { title: "Complaints · Seeka CRM" };
export const dynamic = "force-dynamic";
export default function ComplaintsPage() {
  return (
    <>
      <PageHeader
        title="Complaints"
        subtitle="Customer issues — SLA by priority, escalated when missed"
        actions={
          <Button asChild size="sm">
            <Link href="/crm/complaints/new">
              <Plus className="size-4" />
              New Complaint
            </Link>
          </Button>
        }
      />
      <Suspense><ComplaintsView /></Suspense>
    </>
  );
}
