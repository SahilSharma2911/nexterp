import Link from "next/link";
import { UserPlus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { LeadsView } from "@/modules/crm/leads/leads-view";

export const metadata = { title: "Leads · Seeka CRM" };
export const dynamic = "force-dynamic";

export default function LeadsPage() {
  return (
    <>
      <PageHeader
        title="Leads"
        subtitle="Every inquiry — captured, routed to a dealer, and tracked to conversion"
        actions={
          <Button asChild>
            <Link href="/crm/leads/new"><UserPlus className="size-4" /> Capture Lead</Link>
          </Button>
        }
      />
      <LeadsView />
    </>
  );
}
