import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Pencil } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getFaultCodeDetail } from "@/lib/services/fault-codes";
import {
  COMPONENT_LABELS,
  SEVERITY_LABELS,
  type FaultSeverity,
} from "@/modules/dms/fault-codes/schema";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Fault Code · Seeka Motor" };
export const dynamic = "force-dynamic";

const SEV_STYLE: Record<FaultSeverity, string> = {
  LOW: "text-muted-foreground",
  MEDIUM: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400",
  HIGH: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  CRITICAL: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400",
};

function Field({
  label,
  value,
  className,
}: {
  label: string;
  value: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <p className="mt-0.5 font-medium">{value}</p>
    </div>
  );
}

export default async function FaultCodeDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const f = await getFaultCodeDetail(id);
  if (!f) notFound();

  return (
    <>
      <div className="mb-1">
        <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
          <Link href="/dms/warranties/fault-codes">
            <ArrowLeft className="size-4" /> Fault Codes
          </Link>
        </Button>
      </div>
      <PageHeader
        title={f.code}
        subtitle={f.description}
        actions={
          <Button asChild variant="outline">
            <Link href={`/dms/warranties/fault-codes/${f.id}/edit`}>
              <Pencil className="size-4" /> Edit
            </Link>
          </Button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Attributes */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm">Details</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field
              label="Maps to component"
              value={
                f.component
                  ? COMPONENT_LABELS[f.component as keyof typeof COMPONENT_LABELS]
                  : "— (not mapped)"
              }
            />
            <Field
              label="Severity"
              value={
                <Badge variant="outline" className={SEV_STYLE[f.severity]}>
                  {SEVERITY_LABELS[f.severity]}
                </Badge>
              }
            />
            <Field
              label="Status"
              value={
                <Badge
                  variant="outline"
                  className={
                    f.active
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : "text-muted-foreground"
                  }
                >
                  {f.active ? "Active" : "Inactive"}
                </Badge>
              }
            />
            <Field label="Category" value={f.category ?? "—"} />
            <Field label="Coverage category" value={f.coverageCategory ?? "—"} />
            <Field
              label="Applicable models"
              value={
                f.applicableModels.length ? f.applicableModels.join(", ") : "All models"
              }
              className="col-span-2 sm:col-span-3"
            />
            {f.eligibilityNote && (
              <div className="col-span-2 rounded-md border bg-muted/30 p-3 sm:col-span-3">
                <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
                  Eligibility guidance
                </p>
                <p className="mt-0.5 text-sm">{f.eligibilityNote}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Usage */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Usage</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold tabular-nums">{f.claimCount}</p>
            <p className="text-xs text-muted-foreground">
              warranty claim{f.claimCount === 1 ? "" : "s"} reported this code
            </p>
            <p className="mt-3 text-xs text-muted-foreground">
              Added {fmtDateTime(f.createdAt)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Claims referencing this code */}
      <Card className="mt-5">
        <CardHeader>
          <CardTitle className="text-sm">Claims with this fault code</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {f.claims.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No claims have reported this fault code yet.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Claim</th>
                  <th className="p-3 font-medium">Vehicle</th>
                  <th className="p-3 font-medium">Coverage</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Date</th>
                </tr>
              </thead>
              <tbody>
                {f.claims.map((c) => (
                  <tr key={c.id} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="p-3">
                      <Link
                        href={`/dms/warranty-claims/${c.id}`}
                        className="font-mono text-xs font-medium text-primary hover:underline"
                      >
                        {c.name}
                      </Link>
                    </td>
                    <td className="p-3 font-mono text-xs">{c.vin}</td>
                    <td className="p-3 text-muted-foreground">
                      {c.primaryCoverage ?? "—"}
                    </td>
                    <td className="p-3">
                      <Badge variant="outline">{c.status}</Badge>
                    </td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">
                      {fmtDateTime(c.claimDate)}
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
