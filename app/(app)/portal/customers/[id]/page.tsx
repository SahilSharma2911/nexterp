import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Car, CreditCard, Mail, MapPin, Phone } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDealerCustomerDetail } from "@/lib/services/portal-customers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney } from "@/lib/format";

export const metadata = { title: "Customer · Seeka Motor" };
export const dynamic = "force-dynamic";

const fmtDate = (v: string | null) =>
  v
    ? new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : "—";

export default async function PortalCustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const { id } = await params;
  const c = await getDealerCustomerDetail(session.dealerId, id);
  if (!c) notFound();

  return (
    <>
      <div className="mb-1">
        <Link
          href="/portal/customers"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> My Customers
        </Link>
      </div>
      <PageHeader
        title={c.customerName}
        subtitle="Profile and the vehicles you've sold them"
        actions={
          <Badge variant="secondary" className="font-medium">
            {fmtMoney(c.totalValue)} · {c.vehicles.length} vehicle{c.vehicles.length === 1 ? "" : "s"}
          </Badge>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        {/* Profile */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-sm">Contact</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            <p className="flex items-center gap-2">
              <Phone className="size-4 shrink-0 text-muted-foreground" />
              {c.phone ?? "—"}
            </p>
            <p className="flex items-center gap-2">
              <Mail className="size-4 shrink-0 text-muted-foreground" />
              {c.email ?? "—"}
            </p>
            <p className="flex items-start gap-2">
              <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span>{[c.address, c.city, c.state].filter(Boolean).join(", ") || "—"}</span>
            </p>
            {(c.pan || c.aadhaar) && (
              <p className="flex items-center gap-2">
                <CreditCard className="size-4 shrink-0 text-muted-foreground" />
                {[c.pan && `PAN ${c.pan}`, c.aadhaar && `Aadhaar ${c.aadhaar}`]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Vehicles sold by this dealer */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Car className="size-4 text-muted-foreground" /> Vehicles bought from you
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {c.vehicles.length === 0 ? (
              <p className="px-6 pb-6 text-sm text-muted-foreground">
                No vehicles sold to this customer yet.
              </p>
            ) : (
              <ul className="divide-y">
                {c.vehicles.map((v) => (
                  <li key={v.id}>
                    <Link
                      href={`/portal/stock/vehicle/${v.id}`}
                      className="flex items-center justify-between gap-3 px-6 py-3 hover:bg-muted/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {v.model}
                          {v.variant ? ` · ${v.variant}` : ""}
                          {v.color ? (
                            <span className="text-muted-foreground"> · {v.color}</span>
                          ) : null}
                        </p>
                        <p className="truncate font-mono text-xs text-muted-foreground">{v.vin}</p>
                        {v.warrantyPlanName && (
                          <p className="text-[11px] text-muted-foreground">
                            Warranty: {v.warrantyPlanName}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold tabular-nums">{fmtMoney(v.sellingRate)}</p>
                        <p className="text-[11px] text-muted-foreground">{fmtDate(v.deliveredAt)}</p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
