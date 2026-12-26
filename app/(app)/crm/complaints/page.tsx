import { Suspense } from "react";
import Link from "next/link";
import { ExternalLink, Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { ComplaintsView } from "@/modules/crm/complaints/complaints-view";
export const metadata = { title: "Support Tickets · Seeka CRM" };
export const dynamic = "force-dynamic";
export default function ComplaintsPage() {
  return (
    <>
      <PageHeader
        title="Support Tickets"
        subtitle="Every customer issue, query or request — before purchase, at booking and delivery, and after"
        actions={
          <>
            <Button asChild size="sm" variant="outline">
              <Link href="/support" target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" />
                Customer support form
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/crm/complaints/new">
                <Plus className="size-4" />
                Raise ticket
              </Link>
            </Button>
          </>
        }
      />
      <Suspense><ComplaintsView /></Suspense>
    </>
  );
}
