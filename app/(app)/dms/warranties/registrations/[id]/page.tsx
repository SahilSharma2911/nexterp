import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getWarrantyRegistration } from "@/lib/services/warranty-registrations";
import { COMPONENT_LABELS, type WarrantyComponent } from "@/modules/dms/warranties/schema";
import { RegistrationActions } from "@/modules/dms/warranty-registrations/registration-actions";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Warranty Registration · Seeka Motor" };
export const dynamic = "force-dynamic";

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="text-sm font-medium">{value ?? "—"}</p>
    </div>
  );
}

export default async function RegistrationDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const r = await getWarrantyRegistration(id);
  if (!r) notFound();

  const label = (c: string) =>
    COMPONENT_LABELS[c as WarrantyComponent] ?? c;

  return (
    <>
      <PageHeader
        title={r.certNo}
        subtitle={`${r.vehicle.vin} · ${r.vehicle.model}`}
        actions={
          <Button asChild variant="outline">
            <Link href={`/dms/warranties/registrations/${r.id}/certificate`}>
              <FileText className="size-4" /> Certificate
            </Link>
          </Button>
        }
      />

      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              Registration <Badge variant="outline">{r.status}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
            <Field label="Customer" value={r.customerName} />
            <Field label="Selling dealer" value={r.dealer} />
            <Field label="Plan" value={r.planName} />
            <Field label="Delivery date" value={fmtDateTime(r.deliveryDate)} />
            <Field label="Invoice no." value={r.invoiceNo} />
            <Field
              label="Invoice date"
              value={r.invoiceDate ? fmtDateTime(r.invoiceDate) : "—"}
            />
            <Field label="VIN / chassis" value={r.vehicle.vin} />
            <Field label="Battery serial" value={r.vehicle.batterySerial} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Component coverage</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Component</th>
                  <th className="p-3 font-medium">Start</th>
                  <th className="p-3 font-medium">Expiry</th>
                  <th className="p-3 text-right font-medium">Months</th>
                  <th className="p-3 text-right font-medium">Km limit</th>
                  <th className="p-3 text-right font-medium">SoH %</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {r.coverages.map((c) => (
                  <tr key={c.id} className="border-b last:border-0">
                    <td className="p-3 font-medium">{label(c.component)}</td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">
                      {fmtDateTime(c.startDate)}
                    </td>
                    <td className="p-3 whitespace-nowrap">{fmtDateTime(c.expiryDate)}</td>
                    <td className="p-3 text-right tabular-nums">
                      {c.months}
                      {c.extendedMonths > 0 && (
                        <span className="ml-1 text-xs text-emerald-600">
                          (+{c.extendedMonths})
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {c.kmLimit ?? "—"}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {c.soHThreshold ?? "—"}
                    </td>
                    <td className="p-3">
                      <Badge variant="outline">{c.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <RegistrationActions
          id={r.id}
          coverages={r.coverages.map((c) => ({ id: c.id, label: label(c.component) }))}
        />

        {r.transfers.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Ownership history</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y text-sm">
                {r.transfers.map((t) => (
                  <li key={t.id} className="flex items-center justify-between py-2">
                    <span>
                      {t.fromCustomer ?? "—"} → <span className="font-medium">{t.toCustomer}</span>
                      {t.note && (
                        <span className="ml-2 text-xs text-muted-foreground">{t.note}</span>
                      )}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {fmtDateTime(t.transferredAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
