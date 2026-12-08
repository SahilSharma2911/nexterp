import Link from "next/link";
import {
  listMaterialPlanRuns,
  summarisePlanRuns,
} from "@/lib/services/material-planning";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fmtDateTime, fmtMoney, fmtQty } from "@/lib/format";
import { MaterialPlanningAnalytics } from "@/features/material-planning/planning-analytics";

export const metadata = { title: "Saved Plans · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PlanRunsPage() {
  const runs = await listMaterialPlanRuns();
  const stats = summarisePlanRuns(runs);
  return (
    <>
      <PageHeader
        title="Saved Material Plans"
        subtitle="Point-in-time snapshots of material-planning runs"
      />
      <MaterialPlanningAnalytics {...stats} />
      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Saved</th>
                <th className="p-3 font-medium">BOM</th>
                <th className="p-3 text-right font-medium">Target</th>
                <th className="p-3 text-right font-medium">Buildable</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 text-right font-medium">To procure</th>
                <th className="p-3 font-medium">By</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                  <td className="p-3 whitespace-nowrap text-muted-foreground">
                    <Link
                      href={`/manufacturing/material-planning/runs/${r.id}`}
                      className="text-primary hover:underline"
                    >
                      {fmtDateTime(r.createdAt)}
                    </Link>
                  </td>
                  <td className="p-3">
                    <span className="font-medium">{r.bomName}</span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {r.finishedItemCode}
                    </span>
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtQty(r.targetQty)}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtQty(r.buildable)}
                  </td>
                  <td className="p-3">
                    {r.anyNetShortage ? (
                      <Badge
                        variant="outline"
                        className="border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400"
                      >
                        Must procure
                      </Badge>
                    ) : r.anyShortage ? (
                      <Badge
                        variant="outline"
                        className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                      >
                        Incoming covers
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-400"
                      >
                        Can build
                      </Badge>
                    )}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtMoney(r.totalNetShortageValue)}
                  </td>
                  <td className="p-3 text-muted-foreground">{r.runBy ?? "—"}</td>
                </tr>
              ))}
              {runs.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-muted-foreground">
                    No saved plans yet. Run a plan and hit “Save plan”.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </>
  );
}
