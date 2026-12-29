import { Users } from "lucide-react";
import { getSession } from "@/lib/auth";
import { sessionCanWrite } from "@/lib/permissions";
import { getNetworkCustomers } from "@/lib/services/network-customers";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { fmtMoney } from "@/lib/format";
import { NetworkCustomersTable } from "@/modules/dms/customers/network-customers-table";
import { AddCustomerDialog } from "@/modules/dms/customers/add-customer-dialog";

export const metadata = { title: "Customers · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function DmsCustomersPage() {
  const [rows, session] = await Promise.all([getNetworkCustomers(), getSession()]);
  const canWrite = !!session && sessionCanWrite(session, "dms");

  const withSales = rows.filter((r) => r.vehicleCount + r.partSaleCount > 0);
  const totalValue = rows.reduce((s, r) => s + r.totalValue, 0);
  const stats: StatItem[] = [
    { label: "Customers", value: rows.length, color: "blue" },
    { label: "With a purchase", value: withSales.length, color: "green" },
    { label: "Vehicles sold", value: rows.reduce((s, r) => s + r.vehicleCount, 0) },
    { label: "Total sales value", value: fmtMoney(totalValue) },
  ];

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Everyone across the network — what they bought, and which dealer / distributor (or Seeka) sold it"
        actions={canWrite ? <AddCustomerDialog /> : undefined}
      />
      <div className="space-y-4">
        <StatCards items={stats} count={4} />
        {rows.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-12 text-center text-sm text-muted-foreground">
              <Users className="size-8 text-muted-foreground/40" />
              No customers yet. Add one, or they appear here once a vehicle or part is sold.
            </CardContent>
          </Card>
        ) : (
          <NetworkCustomersTable data={rows} />
        )}
      </div>
    </>
  );
}
