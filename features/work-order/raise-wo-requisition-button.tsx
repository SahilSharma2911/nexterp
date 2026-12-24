"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";

// Buys the missing components: raises a Purchase Requisition from this work
// order's live shortage and hands it to Purchasing (lands in
// /buying/purchase-requisition) with the work-order / BoM context attached.
export function RaiseWorkOrderRequisitionButton({
  workOrderId,
}: {
  workOrderId: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function run() {
    setPending(true);
    try {
      const { data } = await api.post<{ id: string; name: string; itemCount: number }>(
        `/work-orders/${workOrderId}/requisition`,
      );
      toast.success(`Raised ${data.name} → Purchasing`, {
        description: `${data.itemCount} item(s) to procure`,
        action: {
          label: "View request",
          onClick: () => router.push(`/buying/purchase-requisition/${data.id}`),
        },
      });
      router.push(`/buying/purchase-requisition/${data.id}`);
    } catch (e) {
      const msg =
        e && typeof e === "object" && "response" in e
          ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (e as any).response?.data?.error
          : null;
      toast.error(msg || "Couldn't raise the purchase request");
    } finally {
      setPending(false);
    }
  }

  return (
    <Button size="sm" variant="outline" onClick={run} disabled={pending}>
      <ClipboardList className="size-4" />
      {pending ? "Raising…" : "Raise purchase request"}
    </Button>
  );
}
