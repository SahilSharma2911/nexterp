"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

// Warranty setup / configuration sub-nav. The day-to-day pages (Registration
// at Sale, Active Warranties, Plans, Claims, Reports) now live in the sidebar
// "Warranty Management" group; this strip keeps the setup & reference tools
// (eligibility rules, fault codes, OEM mapping, claim reconciliation) one click
// away without cluttering the sidebar.
const ITEMS: { href: string; label: string; match: (p: string) => boolean }[] = [
  { href: "/dms/warranties", label: "Overview", match: (p) => p === "/dms/warranties" },
  {
    href: "/dms/warranties/eligibility",
    label: "Eligibility",
    match: (p) => p.startsWith("/dms/warranties/eligibility"),
  },
  {
    href: "/dms/warranties/fault-codes",
    label: "Fault Codes",
    match: (p) => p.startsWith("/dms/warranties/fault-codes"),
  },
];

// Only the setup / reference pages carry this strip — the main pages
// (Registration at Sale, Active Warranties, Plans, Claims, Reports) are reached
// from the sidebar, so showing the same tabs on top of every page is redundant.
const SETUP_PREFIXES = [
  "/dms/warranties/eligibility",
  "/dms/warranties/fault-codes",
];

export function WarrantyNav() {
  const pathname = usePathname();
  if (!SETUP_PREFIXES.some((p) => pathname.startsWith(p))) return null;
  return (
    <nav className="mb-4 flex flex-wrap gap-1.5 border-b pb-3">
      {ITEMS.map((it) => {
        const active = it.match(pathname);
        return (
          <Link
            key={it.href}
            href={it.href}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
