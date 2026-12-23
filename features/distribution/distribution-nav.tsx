"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

// Shared sub-navigation so Requests (incoming asks) and Allocate & Sell
// (outgoing stock) feel like one "Distribution" module. Styled to match the
// segmented Tabs on /approvals (no icons); Links because the two tabs are two
// routes, not client-switched content.
const TABS = [
  {
    href: "/stock/item-requests",
    label: "Requests",
    match: (p: string) => p.startsWith("/stock/item-requests"),
  },
  {
    href: "/stock/allocation",
    label: "Allocate & Sell",
    match: (p: string) => p.startsWith("/stock/allocation"),
  },
];

export function DistributionNav() {
  const pathname = usePathname();
  return (
    <div className="mb-4 inline-flex h-9 w-fit items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground">
      {TABS.map((t) => {
        const active = t.match(pathname);
        return (
          <Link
            key={t.href}
            href={t.href}
            className={cn(
              "inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium transition-all",
              active
                ? "bg-background text-foreground shadow-sm"
                : "hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
