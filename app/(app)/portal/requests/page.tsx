import { redirect } from "next/navigation";
import Link from "next/link";
import { Plus } from "lucide-react";
import { getSession } from "@/lib/auth";
import { listItemRequests } from "@/lib/services/item-requests";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "My Requests · Seeka Motor" };
export const dynamic = "force-dynamic";

const STATUS_TONE: Record<string, string> = {
  PENDING: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  APPROVED: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  PARTIALLY_APPROVED: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  FULFILLED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  REJECTED: "bg-red-500/15 text-red-600 dark:text-red-400",
  CANCELLED: "bg-muted text-muted-foreground",
};

export default async function PortalRequestsPage() {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const rows = await listItemRequests({ channel: "DEALER", dealerId: session.dealerId });

  return (
    <>
      <PageHeader
        title="My Requests"
        subtitle="Stock you've requested from Seeka Motors and where each one stands"
        actions={
          <Button asChild>
            <Link href="/portal/requests/new">
              <Plus className="size-4" /> Raise a request
            </Link>
          </Button>
        }
      />
      <Card>
        <CardContent className="overflow-x-auto p-0">
          {rows.length === 0 ? (
            <p className="px-6 py-8 text-center text-sm text-muted-foreground">
              No requests yet. Click <strong>Raise a request</strong> to ask for stock.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Request</th>
                  <th className="p-3 font-medium">Raised</th>
                  <th className="p-3 text-right font-medium">Items</th>
                  <th className="p-3 text-right font-medium">Requested</th>
                  <th className="p-3 text-right font-medium">Approved</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="p-3 font-mono text-xs">{r.name}</td>
                    <td className="p-3 text-muted-foreground">{fmtDateTime(r.createdAt)}</td>
                    <td className="p-3 text-right tabular-nums">{r.lineCount}</td>
                    <td className="p-3 text-right tabular-nums">{r.requestedQty}</td>
                    <td className="p-3 text-right tabular-nums">{r.approvedQty}</td>
                    <td className="p-3">
                      <Badge className={STATUS_TONE[r.status] ?? ""} variant="secondary">
                        {r.status.replace("_", " ").toLowerCase()}
                      </Badge>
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
