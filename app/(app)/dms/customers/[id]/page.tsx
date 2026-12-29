import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Car, CreditCard, Mail, MapPin, Phone, Store, Wrench } from "lucide-react";
import { getNetworkCustomerDetail } from "@/lib/services/network-customers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtMoney } from "@/lib/format";

export const metadata = { title: "Customer · Seeka Motor" };
export const dynamic = "force-dynamic";

const fmtDate = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";

// Aadhaar is sensitive — show only the last 4 digits.
const maskAadhaar = (a: string) => `•••• •••• ${a.replace(/\s/g, "").slice(-4)}`;

export default async function DmsCustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const c = await getNetworkCustomerDetail(id);
  if (!c) notFound();

  const vehicleCount = c.sales.filter((s) => s.kind === "VEHICLE").length;
  const partCount = c.sales.filter((s) => s.kind === "PART").length;

  return (
    <>
      <div className="mb-1">
        <Link
          href="/dms/customers"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Customers
        </Link>
      </div>
      <PageHeader
        title={c.customerName}
        subtitle={[c.code, c.classification].filter(Boolean).join(" · ") || "Customer profile & purchase history"}
        actions={
          <Badge variant="secondary" className="font-medium">
            {fmtMoney(c.totalValue)} · {c.sales.length} purchase{c.sales.length === 1 ? "" : "s"}
          </Badge>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        {/* Profile / KYC */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-sm">Contact &amp; KYC</CardTitle>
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
                {[c.pan && `PAN ${c.pan}`, c.aadhaar && `Aadhaar ${maskAadhaar(c.aadhaar)}`]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Everything sold to this customer — by whom */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              Purchases
              <span className="text-xs font-normal text-muted-foreground">
                {vehicleCount} vehicle{vehicleCount === 1 ? "" : "s"} · {partCount} part{partCount === 1 ? "" : "s"}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {c.sales.length === 0 ? (
              <p className="px-6 pb-6 text-sm text-muted-foreground">
                Nothing sold to this customer yet.
              </p>
            ) : (
              <ul className="divide-y">
                {c.sales.map((s) => {
                  const Icon = s.kind === "VEHICLE" ? Car : Wrench;
                  const body = (
                    <div className="flex items-center justify-between gap-3 px-6 py-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                          <Icon className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-medium">{s.title}</p>
                          {s.subtitle && (
                            <p className="truncate font-mono text-xs text-muted-foreground">{s.subtitle}</p>
                          )}
                          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                            <Store className="size-3" /> Sold by {s.seller}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold tabular-nums">{fmtMoney(s.amount)}</p>
                        <p className="text-[11px] text-muted-foreground">{fmtDate(s.at)}</p>
                      </div>
                    </div>
                  );
                  return (
                    <li key={s.id}>
                      {s.vehicleId ? (
                        <Link href={`/dms/vehicles/${s.vehicleId}`} className="block hover:bg-muted/40">
                          {body}
                        </Link>
                      ) : (
                        body
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
