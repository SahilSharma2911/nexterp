import { redirect } from "next/navigation";
import { ArrowDownToLine, ArrowUpFromLine, Undo2, Wallet } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDealerAccountStatement } from "@/lib/services/dealer-account";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { fmtMoney, fmtDateTime } from "@/lib/format";

export const metadata = { title: "Account · Seeka Motor" };
export const dynamic = "force-dynamic";

const KIND = {
  RECEIVED: { label: "Received", icon: ArrowDownToLine, tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  SOLD: { label: "Sold", icon: ArrowUpFromLine, tone: "bg-blue-500/15 text-blue-700 dark:text-blue-300" },
  RETURNED: { label: "Returned", icon: Undo2, tone: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
} as const;

export default async function PortalAccountPage() {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const st = await getDealerAccountStatement(session.dealerId);

  const stats: StatItem[] = [
    { label: "Stock taken (Seeka / distributor)", value: fmtMoney(st.totalReceived), color: "green" },
    { label: "Sold to customers", value: fmtMoney(st.totalSold), color: "blue" },
    { label: "Returned", value: fmtMoney(st.totalReturned) },
    { label: "Net balance", value: fmtMoney(st.balance), color: "blue" },
  ];

  return (
    <>
      <PageHeader
        title="Account"
        subtitle="A running statement of everything you've taken from Seeka / your distributor and sold to customers"
      />
      <div className="space-y-4">
        <StatCards items={stats} count={4} />

        <Card>
          <CardContent className="overflow-x-auto p-0">
            {st.entries.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-12 text-center text-sm text-muted-foreground">
                <Wallet className="size-8 text-muted-foreground/40" />
                No account activity yet. Stock you receive and sales you make will
                appear here.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/30 text-left text-xs text-muted-foreground">
                    <th className="p-3 font-medium">Date</th>
                    <th className="p-3 font-medium">Activity</th>
                    <th className="p-3 font-medium">Details</th>
                    <th className="p-3 text-right font-medium">Amount</th>
                    <th className="p-3 text-right font-medium">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {st.entries.map((e) => {
                    const k = KIND[e.kind];
                    const Icon = k.icon;
                    const positive = e.amount >= 0;
                    return (
                      <tr key={e.id} className="border-b last:border-0 align-top">
                        <td className="p-3 whitespace-nowrap text-muted-foreground">
                          {fmtDateTime(e.at)}
                        </td>
                        <td className="p-3">
                          <span className="inline-flex items-center gap-2">
                            <Badge variant="secondary" className={k.tone}>
                              <Icon className="size-3.5" /> {k.label}
                            </Badge>
                            <span className="font-medium">{e.label}</span>
                          </span>
                        </td>
                        <td className="p-3 text-muted-foreground">{e.detail ?? "—"}</td>
                        <td
                          className={`p-3 text-right tabular-nums font-medium ${
                            positive
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {positive ? "+" : "−"}
                          {fmtMoney(Math.abs(e.amount))}
                        </td>
                        <td className="p-3 text-right tabular-nums">{fmtMoney(e.balanceAfter)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
