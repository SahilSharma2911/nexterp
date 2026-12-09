import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ShieldPlus } from "lucide-react";
import { listWarrantyRegistrations } from "@/lib/services/warranty-registrations";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Warranty Registrations · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function WarrantyRegistrationsPage(props: {
  searchParams: Promise<{ page?: string }>;
}) {
  const sp = await props.searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await listWarrantyRegistrations({
    page,
    limit: 30,
    search: "",
    sort: "createdAt:desc",
  });

  return (
    <>
      <PageHeader
        title="Warranty Registrations"
        subtitle="Master warranty records issued at sale"
        actions={
          <Button asChild>
            <Link href="/dms/warranties/register">
              <ShieldPlus className="size-4" /> Register Warranty
            </Link>
          </Button>
        }
      />
      <Card>
        <CardContent className="overflow-x-auto p-0">
          {data.rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No warranty registrations yet. Use “Register Warranty” to issue one.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Certificate</th>
                  <th className="p-3 font-medium">Vehicle</th>
                  <th className="p-3 font-medium">Customer</th>
                  <th className="p-3 font-medium">Plan</th>
                  <th className="p-3 text-right font-medium">Coverages</th>
                  <th className="p-3 font-medium">Delivered</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="p-3">
                      <Link
                        href={`/dms/warranties/registrations/${r.id}`}
                        className="font-mono text-xs font-medium text-primary hover:underline"
                      >
                        {r.certNo}
                      </Link>
                    </td>
                    <td className="p-3">
                      <span className="font-mono text-xs">{r.vin}</span>
                      <span className="ml-2 text-muted-foreground">{r.model}</span>
                    </td>
                    <td className="p-3">{r.customerName ?? "—"}</td>
                    <td className="p-3 text-muted-foreground">{r.planName ?? "—"}</td>
                    <td className="p-3 text-right tabular-nums">{r.coverageCount}</td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">
                      {fmtDateTime(r.deliveryDate)}
                    </td>
                    <td className="p-3">
                      <Badge variant="outline">{r.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
