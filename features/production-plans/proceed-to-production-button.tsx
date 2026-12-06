"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Factory } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { useCanWrite } from "@/components/session-context";

// "Proceed to production" from a saved material plan — the sufficient-stock
// branch of the planning flow. Creates a Production Plan for the finished item +
// target qty and opens it (generate Work Orders from there).
export function ProceedToProductionButton({ runId }: { runId: string }) {
  const router = useRouter();
  const canWrite = useCanWrite("manufacturing");
  const [pending, setPending] = useState(false);

  if (!canWrite) return null;

  async function run() {
    setPending(true);
    try {
      const { data } = await api.post<{ id: string; name: string }>(
        `/material-planning/runs/${runId}/production-plan`,
      );
      toast.success(`Production plan ${data.name} created`, {
        action: {
          label: "Open",
          onClick: () => router.push(`/manufacturing/production-plans/${data.id}`),
        },
      });
      router.push(`/manufacturing/production-plans/${data.id}`);
    } catch (e) {
      const msg =
        e && typeof e === "object" && "response" in e
          ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (e as any).response?.data?.error
          : null;
      toast.error(msg || "Couldn't create the production plan");
    } finally {
      setPending(false);
    }
  }

  return (
    <Button size="sm" variant="outline" onClick={run} disabled={pending}>
      <Factory className="size-4" /> {pending ? "Creating…" : "Proceed to Production"}
    </Button>
  );
}
