import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Truck, Phone, User, BadgeInfo } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { StatusBadge } from "@/modules/dms/vehicles/columns";
import { getTransporterDetail } from "@/lib/services/transporters";
import { fmtDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

const dash = <span className="text-muted-foreground">—</span>;

export default async function TransporterDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const t = await getTransporterDetail(id);
  if (!t) notFound();

  const stats: StatItem[] = [
    { label: "Total dispatched", value: t.totalDispatched, color: "blue" },
    { label: "In transit now", value: t.inTransit, color: "amber" },
    {
      label: "Last dispatch",
      value: t.lastDispatchAt ? fmtDateTime(t.lastDispatchAt) : "—",
      color: "teal",
    },
  ];

  return (
    <div className="space-y-5">
      <Link
        href="/dms/transporters"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Back to transporters
      </Link>

      {/* Header */}
      <Card>
        <CardContent className="flex flex-wrap items-start justify-between gap-4 p-5">
          <div className="min-w-0 space-y-2">
            <div className="flex items-center gap-2">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Truck className="size-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-semibold tracking-tight">{t.name}</h1>
                  {!t.active && <Badge variant="outline">Inactive</Badge>}
                </div>
                {t.notes && <p className="text-sm text-muted-foreground">{t.notes}</p>}
              </div>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-1 pl-12 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Truck className="size-3.5" /> {t.vehicleNo ?? dash}
              </span>
              <span className="flex items-center gap-1.5">
                <User className="size-3.5" /> {t.contactPerson ?? dash}
              </span>
              <span className="flex items-center gap-1.5">
                <Phone className="size-3.5" /> {t.phone ?? dash}
              </span>
              <span className="flex items-center gap-1.5">
                <BadgeInfo className="size-3.5" /> GSTIN {t.gstin ?? dash}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      <StatCards items={stats} />

      {/* Dispatch history */}
      <Card className="gap-0 pt-0 pb-0">
        <CardHeader className="border-b py-4">
          <CardTitle className="text-sm">Dispatch history</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {t.dispatches.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              No vehicles dispatched through this transporter yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>VIN</TableHead>
                  <TableHead>Model</TableHead>
                  <TableHead>Dealer / distributor</TableHead>
                  <TableHead>Dispatched</TableHead>
                  <TableHead>Truck</TableHead>
                  <TableHead>LR / docket</TableHead>
                  <TableHead>E-way</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {t.dispatches.map((d) => (
                  <TableRow key={d.vehicleId}>
                    <TableCell>
                      <Link
                        href={`/dms/vehicles/${d.vehicleId}`}
                        className="font-mono text-xs font-medium text-primary hover:underline"
                      >
                        {d.vin}
                      </Link>
                    </TableCell>
                    <TableCell className="text-sm">{d.model}</TableCell>
                    <TableCell className="text-sm">{d.dealer ?? dash}</TableCell>
                    <TableCell className="text-sm">
                      {d.dispatchDate ? fmtDateTime(d.dispatchDate) : dash}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {d.dispatchVehicleNo ?? dash}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {d.dispatchDocketNo ?? dash}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{d.ewayBillNo ?? dash}</TableCell>
                    <TableCell>
                      <StatusBadge status={d.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
