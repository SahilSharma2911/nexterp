"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { useCanWrite } from "@/components/session-context";

// Raises a Material Purchase Request from a plan run's net shortages and hands
// it to Purchasing. Material Planning never creates a PO directly (M-6).
export function RaiseRequisitionButton({ runId }: { runId: string }) {
  const router = useRouter();
  const canWrite = useCanWrite("manufacturing");
  const [pending, setPending] = useState(false);

  if (!canWrite) return null;

  async function run() {
    setPending(true);
    try {
      const { data } = await api.post<{ id: string; name: string; itemCount: number }>(
        `/material-planning/runs/${runId}/requisition`,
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
    <Button size="sm" onClick={run} disabled={pending}>
      <ClipboardList className="size-4" />{" "}
      {pending ? "Raising…" : "Raise Purchase Request"}
    </Button>
  );
}
