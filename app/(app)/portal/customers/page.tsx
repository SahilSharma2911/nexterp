import { redirect } from "next/navigation";
import { Users } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDealerCustomers } from "@/lib/services/portal-customers";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { PortalCustomersTable } from "@/modules/portal/portal-customers-table";

export const metadata = { title: "My Customers · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalCustomersPage() {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const customers = await getDealerCustomers(session.dealerId);

  return (
    <>
      <PageHeader
        title="My Customers"
        subtitle="People you've delivered a vehicle to — and what they bought from you"
      />

      {customers.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center text-sm text-muted-foreground">
            <Users className="size-8 text-muted-foreground/40" />
            No customers yet. They appear here once you deliver a vehicle to a buyer.
          </CardContent>
        </Card>
      ) : (
        <PortalCustomersTable data={customers} />
      )}
    </>
  );
}
