import Link from "next/link";
import {
  ShieldPlus,
  ScrollText,
  ShieldCheck,
  CalendarClock,
  CalendarPlus,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  listWarrantyRegistrations,
  warrantyRegistrationAnalytics,
} from "@/lib/services/warranty-registrations";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Warranties · Seeka Motor" };
export const dynamic = "force-dynamic";

function Stat({
  icon: Icon,
  tone,
  label,
  value,
  sub,
}: {
  icon: typeof ScrollText;
  tone: string;
  label: string;
  value: string | number;
  sub: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${tone}`}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs text-muted-foreground">{label}</p>
          <p className="text-xl font-bold tabular-nums">{value}</p>
          <p className="text-[11px] text-muted-foreground">{sub}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export default async function WarrantiesPage(props: {
  searchParams: Promise<{ page?: string }>;
}) {
  const sp = await props.searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const [data, stats] = await Promise.all([
    listWarrantyRegistrations({ page, limit: 30, search: "", sort: "createdAt:desc" }),
    warrantyRegistrationAnalytics(),
  ]);

  return (
    <>
      <PageHeader
        title="Warranties"
        subtitle="Warranty certificates issued at sale — one per vehicle. Open a certificate to see its component coverages, timeline and claims."
        actions={
          <Button asChild>
            <Link href="/dms/warranties/register">
              <ShieldPlus className="size-4" /> Register Warranty
            </Link>
          </Button>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          icon={ShieldCheck}
          tone="text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10"
          label="Active certificates"
          value={stats.active}
          sub={`${stats.coverages} component coverages`}
        />
        <Stat
          icon={CalendarClock}
          tone="text-amber-600 bg-amber-50 dark:bg-amber-500/10"
          label="Expiring soon"
          value={stats.expiringSoon}
          sub="a coverage ends in ≤ 30 days"
        />
        <Stat
          icon={ScrollText}
          tone="text-blue-600 bg-blue-50 dark:bg-blue-500/10"
          label="Total certificates"
          value={stats.total}
          sub={`${stats.voided} cancelled`}
        />
        <Stat
          icon={CalendarPlus}
          tone="text-violet-600 bg-violet-50 dark:bg-violet-500/10"
          label="Registered this month"
          value={stats.thisMonth}
          sub="at delivery"
        />
      </div>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          {data.rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No warranty certificates yet. Use “Register Warranty” to issue one.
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
