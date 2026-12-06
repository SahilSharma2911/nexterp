import Link from "next/link";
import { getStockLedger } from "@/actions/reports";
import { PageHeader } from "@/components/page-header";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { getLedgerSummary } from "@/lib/services/stock-reports";
import { LedgerOverview } from "@/features/stock-reports/summaries";
import { StockLedgerTable } from "./columns";

export const dynamic = "force-dynamic";

export default async function StockLedgerPage({
  searchParams,
}: {
  searchParams: Promise<{ item?: string; warehouse?: string }>;
}) {
  const sp = await searchParams;
  // Ignore malformed ids rather than crash the page on a bad link.
  const item = isUuid(sp.item) ? sp.item : undefined;
  const warehouse = isUuid(sp.warehouse) ? sp.warehouse : undefined;
  const [rows, summary] = await Promise.all([
    getStockLedger({ itemId: item, warehouseId: warehouse }),
    getLedgerSummary({ itemId: item, warehouseId: warehouse }),
  ]);
  const itemRow = item
    ? await prisma.item.findUnique({
        where: { id: item },
        select: { itemCode: true, itemName: true },
      })
    : null;

  return (
    <>
      <PageHeader
        title="Stock Ledger"
        subtitle={
          itemRow
            ? `Movements of ${itemRow.itemCode} — ${itemRow.itemName} (max 500)`
            : "Every stock movement, most recent first (max 500)"
        }
        actions={
          item || warehouse ? (
            <Link href="/stock/ledger" className="text-sm text-primary hover:underline">
              Show all items
            </Link>
          ) : undefined
        }
      />
      <div className="space-y-4">
        <LedgerOverview s={summary} />
        <StockLedgerTable data={rows} />
      </div>
    </>
  );
}
