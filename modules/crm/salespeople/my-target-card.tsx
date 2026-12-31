"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { api } from "@/lib/axios";
import { useCrmMe } from "@/modules/crm/use-crm-me";
import { ManagerTargetPanel } from "./manager-target-panel";
import type { ManagerProgress } from "./manager-target-schema";

/** A Seeka sales manager's own month target on their CRM home (read-only). Renders nothing for anyone else. */
export function MyTargetCard() {
  const { data: me } = useCrmMe();
  const mine = me?.level === "region";
  const { data } = useQuery({
    queryKey: ["crm", "my-manager-target", me?.userId],
    queryFn: async () => (await api.get<{ progress: ManagerProgress }>(`/crm/sales-managers/${me!.userId}/target`)).data,
    enabled: mine,
    staleTime: 60_000,
  });
  if (!mine || !data) return null;
  return (
    <div className="mb-4 space-y-1.5">
      <ManagerTargetPanel progress={data.progress} title="My target" note="Central hasn't set your target for this month yet." />
      <Link href="/crm/salespeople" className="inline-block text-xs text-primary hover:underline">See my dealers&apos; progress and activity →</Link>
    </div>
  );
}
