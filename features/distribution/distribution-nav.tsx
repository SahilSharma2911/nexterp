"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Inbox, Share2 } from "lucide-react";
import { cn } from "@/lib/utils";

// Shared sub-navigation so Requests (incoming asks) and Allocate & Sell
// (outgoing stock) feel like one "Distribution" module — every request lands in
// one place, no per-channel splits.
const TABS = [
  {
    href: "/stock/item-requests",
    label: "Requests",
    icon: Inbox,
    match: (p: string) => p.startsWith("/stock/item-requests"),
  },
  {
    href: "/stock/allocation",
    label: "Allocate & Sell",
    icon: Share2,
    match: (p: string) => p.startsWith("/stock/allocation"),
  },
];

export function DistributionNav() {
  const pathname = usePathname();
  return (
    <nav className="mb-4 flex flex-wrap gap-1.5 border-b pb-3">
      {TABS.map((t) => {
        const active = t.match(pathname);
        return (
          <Link
            key={t.href}
            href={t.href}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <t.icon className="size-4" />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
