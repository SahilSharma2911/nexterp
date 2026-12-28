import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Store, Phone, Mail, User } from "lucide-react";
import { getSession } from "@/lib/auth";
import {
  getDistributorInfo,
  getChildDealerDetail,
} from "@/lib/services/distributor-allocation";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { fmtMoney, fmtDateTime } from "@/lib/format";

export const metadata = { title: "Dealer · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function ChildDealerDetailPage({
  params,
}: {
  params: Promise<{ dealerId: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const info = await getDistributorInfo(session.dealerId);
  if (!info?.isDistributor) redirect("/portal/network");

  const { dealerId } = await params;
  const d = await getChildDealerDetail(info.id, dealerId);
  if (!d) notFound();

  const contacts = [
    d.contactPerson && { icon: User, text: d.contactPerson },
    d.phone && { icon: Phone, text: d.phone },
    d.email && { icon: Mail, text: d.email },
  ].filter(Boolean) as { icon: typeof User; text: string }[];

  const stats: StatItem[] = [
    { label: "Stock lines", value: d.stock.length, color: "blue" },
    { label: "Units on hand", value: d.totalUnits },
    { label: "Stock value", value: fmtMoney(d.stockValue), color: "green" },
    { label: "Open requests", value: d.requests.length, color: "amber" },
  ];

  return (
    <>
      <div className="mb-1">
        <Link
          href="/portal/network"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> My Dealers
        </Link>
      </div>
      <PageHeader
        title={d.name}
        subtitle={`${d.code}${d.city ? ` · ${d.city}${d.state ? `, ${d.state}` : ""}` : ""}`}
        actions={
          <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Store className="size-5" />
          </span>
        }
      />

      <div className="space-y-5">
        {contacts.length > 0 && (
          <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-xl border bg-card px-4 py-3 text-sm">
            {contacts.map((c, i) => (
              <span key={i} className="inline-flex items-center gap-1.5 text-muted-foreground">
                <c.icon className="size-4" /> {c.text}
              </span>
            ))}
          </div>
        )}

        <StatCards items={stats} count={4} />

        {/* Open requests from this dealer */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Open requests</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            {d.requests.length === 0 ? (
              <p className="px-6 py-6 text-center text-sm text-muted-foreground">
                No open requests from this dealer.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-3 font-medium">Request</th>
                    <th className="p-3 font-medium">Items</th>
                    <th className="p-3 font-medium">Status</th>
                    <th className="p-3 font-medium">Raised</th>
                  </tr>
                </thead>
                <tbody>
                  {d.requests.map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="p-3 font-mono text-xs">{r.name}</td>
                      <td className="p-3 text-muted-foreground">
                        {r.lines
                          .filter((l) => l.outstanding > 0)
                          .map((l) => `${l.itemName} ×${l.outstanding}`)
                          .join(", ") || "—"}
                      </td>
                      <td className="p-3">
                        <Badge variant="outline">{r.status}</Badge>
                      </td>
                      <td className="p-3 whitespace-nowrap text-muted-foreground">
                        {fmtDateTime(r.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {/* What this dealer holds */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Current stock</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            {d.stock.length === 0 ? (
              <p className="px-6 py-6 text-center text-sm text-muted-foreground">
                This dealer holds no stock yet.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-3 font-medium">Item</th>
                    <th className="p-3 text-right font-medium">Qty</th>
                    <th className="p-3 text-right font-medium">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {d.stock.map((l) => (
                    <tr key={l.itemId} className="border-b last:border-0">
                      <td className="p-3">
                        <div className="font-medium">{l.itemName}</div>
                        <div className="font-mono text-xs text-muted-foreground">
                          {l.itemCode}
                        </div>
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {l.qty} <span className="text-xs text-muted-foreground">{l.uom}</span>
                      </td>
                      <td className="p-3 text-right tabular-nums">{fmtMoney(l.stockValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
