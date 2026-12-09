"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

// Shared sub-navigation across the whole Warranty area so every tool is one
// click away and consistently placed (rendered by the warranties &
// warranty-claims layouts).
const ITEMS: { href: string; label: string; match: (p: string) => boolean }[] = [
  { href: "/dms/warranties", label: "Overview", match: (p) => p === "/dms/warranties" },
  {
    href: "/dms/warranties/registrations",
    label: "Registrations",
    match: (p) => p.startsWith("/dms/warranties/registrations") || p.startsWith("/dms/warranties/register"),
  },
  {
    href: "/dms/warranty-claims",
    label: "Claims",
    match: (p) => p === "/dms/warranty-claims" || (p.startsWith("/dms/warranty-claims/") && !p.includes("reconciliation")),
  },
  {
    href: "/dms/warranties/eligibility",
    label: "Eligibility",
    match: (p) => p.startsWith("/dms/warranties/eligibility"),
  },
  {
    href: "/dms/warranty-claims/reconciliation",
    label: "Reconciliation",
    match: (p) => p.includes("/reconciliation"),
  },
  {
    href: "/dms/warranties/plans",
    label: "Plans",
    match: (p) => p.startsWith("/dms/warranties/plans"),
  },
  {
    href: "/dms/warranties/fault-codes",
    label: "Fault Codes",
    match: (p) => p.startsWith("/dms/warranties/fault-codes"),
  },
  {
    href: "/dms/warranties/oem-mapping",
    label: "OEM Mapping",
    match: (p) => p.startsWith("/dms/warranties/oem-mapping"),
  },
  {
    href: "/dms/warranties/analytics",
    label: "Analytics",
    match: (p) => p.startsWith("/dms/warranties/analytics"),
  },
];

export function WarrantyNav() {
  const pathname = usePathname();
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
