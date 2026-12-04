"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import type { PoDraftResult } from "@/lib/services/plan-procurement";

export function DraftPosButton({ runId }: { runId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function run() {
    setPending(true);
    try {
      const { data } = await api.post<PoDraftResult>(
        `/material-planning/runs/${runId}/draft-pos`,
      );
      const made = data.created.length;
      const skipped = data.skipped.length;
      if (made === 0) {
        toast.warning(
          skipped > 0
            ? `No drafts created — ${skipped} item(s) have no approved supplier.`
            : "Nothing to procure — no net shortages.",
        );
      } else {
        toast.success(
          `Created ${made} draft PO(s)${skipped > 0 ? ` · ${skipped} item(s) skipped` : ""}`,
          {
            description: data.created
              .map((c) => `${c.name} → ${c.supplierName}`)
              .join(", "),
            action: {
              label: "View POs",
              onClick: () => router.push("/buying/purchase-order"),
            },
          },
        );
      }
    } catch {
      toast.error("Couldn't create draft POs");
    } finally {
      setPending(false);
    }
  }

  return (
    <Button size="sm" onClick={run} disabled={pending}>
      <ShoppingCart className="size-4" />{" "}
      {pending ? "Drafting…" : "Create draft POs"}
    </Button>
  );
}
