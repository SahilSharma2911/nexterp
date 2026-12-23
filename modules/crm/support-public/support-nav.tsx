"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function SupportNav() {
  const path = usePathname();
  const items = [
    { href: "/support", label: "Raise a ticket" },
    { href: "/support/track", label: "Track a ticket" },
  ];
  return (
    <nav className="flex rounded-lg border bg-muted/40 p-0.5" aria-label="Support">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={path === i.href ? "page" : undefined}
          className={cn(
            "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
            path === i.href ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
