import Link from "next/link";
import { Copy, UserPlus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { CustomersView } from "@/modules/crm/customers/customers-view";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Customers · Seeka CRM" };
export const dynamic = "force-dynamic";

export default async function CrmCustomersPage() {
  // Duplicate review is a central-team tool (dealer logins never see it).
  const session = await getSession();
  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Everyone in the CRM — open a Customer 360"
        actions={
          <>
            {session && session.role !== "DEALER" && (
              <Button asChild variant="outline">
                <Link href="/crm/customers/duplicates"><Copy className="size-4" /> Review duplicates</Link>
              </Button>
            )}
            <Button asChild>
              <Link href="/crm/customers/new"><UserPlus className="size-4" /> Add customer</Link>
            </Button>
          </>
        }
      />
      <CustomersView />
    </>
  );
}
