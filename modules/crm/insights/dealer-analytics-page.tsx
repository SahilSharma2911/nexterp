"use client";

import { useSearchParams } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useCrmMe } from "@/modules/crm/use-crm-me";
import { DealerAnalyticsView } from "./dealer-view";
import { DealerList } from "./dealer-list";

// Central / regional managers start on the list of dealerships; picking one
// (?dealer=) opens its full analytics. A dealer login goes straight to its own.
export function DealerAnalyticsPage() {
  const sp = useSearchParams();
  const { data: me } = useCrmMe();
  const dealer = sp.get("dealer") ?? "";
  if (!me) return <Skeleton className="h-96 w-full" />;
  const network = me.level === "central" || me.level === "region";
  if (network && !dealer) return <DealerList />;
  return (
    <div className="space-y-3">
      {/* List and dealer share one address (?dealer=), so this always goes to the list. */}
      {network && (
        <Link href="/crm/dealer-analytics" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" /> All dealerships
        </Link>
      )}
      <DealerAnalyticsView key={dealer} initialDealer={dealer} />
    </div>
  );
}
