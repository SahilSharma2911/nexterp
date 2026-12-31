"use client";

import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useCrmMe } from "@/modules/crm/use-crm-me";

// Central-only CRM screens (routing, network coverage): anyone else opening the
// URL gets a polite note instead of the page. The APIs refuse them anyway.
export function CentralOnly({ children, what }: { children: ReactNode; what: string }) {
  const { data: me, isLoading } = useCrmMe();
  if (isLoading) return <Skeleton className="h-40 w-full" />;
  if (me?.level !== "central")
    return (
      <p className="rounded-lg border p-6 text-sm text-muted-foreground">
        {what} is managed by the Seeka central team and isn&apos;t available for your login.
      </p>
    );
  return <>{children}</>;
}
