"use client";

import Link from "next/link";
import { Factory } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCanWrite } from "@/components/session-context";

// "Proceed to production" from a saved material plan — the sufficient-stock
// branch of the planning flow. Opens a new Work Order with this plan's BOM
// prefilled (materials are granted to the production store, then it builds).
export function ProceedToProductionButton({ bomId }: { bomId: string }) {
  const canWrite = useCanWrite("manufacturing");
  if (!canWrite) return null;

  return (
    <Button asChild size="sm" variant="outline">
      <Link href={`/manufacturing/work-order/new?bom=${bomId}`}>
        <Factory className="size-4" /> Proceed to Production
      </Link>
    </Button>
  );
}
