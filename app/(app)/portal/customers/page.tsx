import { redirect } from "next/navigation";
import Link from "next/link";
import { ChevronRight, Users } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDealerCustomers } from "@/lib/services/portal-customers";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { fmtMoney } from "@/lib/format";

export const metadata = { title: "My Customers · Seeka Motor" };
export const dynamic = "force-dynamic";

const fmtDate = (v: string | null) =>
  v
    ? new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : "—";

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
        <Card>
          <CardContent className="p-0">
            <ul className="divide-y">
              {customers.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/portal/customers/${c.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{c.customerName}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {[c.phone, c.city].filter(Boolean).join(" · ") || "—"}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <p className="text-sm font-semibold tabular-nums">{fmtMoney(c.totalValue)}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {c.vehicleCount} vehicle{c.vehicleCount > 1 ? "s" : ""} · last {fmtDate(c.lastDeliveredAt)}
                        </p>
                      </div>
                      <ChevronRight className="size-4 text-muted-foreground" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </>
  );
}
