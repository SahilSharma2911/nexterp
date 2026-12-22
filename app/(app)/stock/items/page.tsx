import Link from "next/link";
import { Download, Upload } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { Button } from "@/components/ui/button";
import { ItemsTable } from "@/features/items/items-table";
import { ItemAnalytics } from "@/features/items/item-analytics";
import { ItemScanPanel } from "@/features/items/item-scan-panel";

export const metadata = { title: "Central Items · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function ItemsPage() {
  return (
    <>
      <PageHeader
        title="Central Items"
        subtitle="Master catalogue — parts, components & materials. Product-level items and finished Products live on their own pages."
        actions={
          <div className="flex items-center gap-2">
            <Button asChild variant="outline">
              {/* API file download, not a page nav */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/api/items/export">
                <Download className="size-4" />
                Export
              </a>
            </Button>
            <Button asChild variant="outline">
              <Link href="/stock/items/import">
                <Upload className="size-4" />
                Import
              </Link>
            </Button>
            <NewButton href="/stock/items/new" label="New Central Item" area="stock" />
          </div>
        }
      />
      <div className="space-y-6">
        <ItemAnalytics />
        <ItemScanPanel />
        <ItemsTable excludeType="FINISHED_GOOD" itemLevel="CENTRAL" />
      </div>
    </>
  );
}
