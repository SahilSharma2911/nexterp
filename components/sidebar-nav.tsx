"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  SlidersHorizontal,
  PieChart,
  ArrowLeftRight,
  BookOpen,
  BookOpenCheck,
  Boxes,
  Gauge,
  Calculator,
  History,
  ChevronDown,
  ClipboardList,
  Inbox,
  TriangleAlert,
  ClipboardCheck,
  Factory,
  FileText,
  Layers,
  LayoutDashboard,
  Package,
  PackageCheck,
  PackagePlus,
  PanelLeft,
  PanelLeftClose,
  ReceiptText,
  Scale,
  ScrollText,
  Share2,
  // Send, ShoppingBag — used only by the hidden Delivery Note / Sales Order nav
  ShoppingCart,
  Truck,
  Users,
  Wallet,
  Warehouse,
} from "lucide-react";
import {
  BadgeIndianRupee,
  BadgePercent,
  Building2,
  Store,
  ShoppingBag,
  CalendarClock,
  Car,
  HardHat,
  LayoutGrid,
  Megaphone,
  BarChart3,
  Contact,
  Puzzle,
  ShieldCheck,
  FileWarning,
  UserCog,
  Workflow,
  MessageSquareWarning,
  Route,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { UserMenu } from "@/components/user-menu";
import { useCrmMe } from "@/modules/crm/use-crm-me";
import {
  sessionCanNav,
  sessionCanNavFeature,
  isAdmin,
  type Area,
  type Feature,
  type Role,
} from "@/lib/permissions";
import { isModuleEnabled, type ModuleId } from "@/lib/modules";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const HEADING_AREA: Record<string, Area | null> = {
  // Group shows for everyone; the deep-dashboard items inside are gated per area.
  Dashboards: null,
  Requests: null,
  // Self-service "my team" view — staff only (admins manage teams in Settings).
  "My Workspace": null,
  "My Dealership": "portal",
  "My CRM": "portal",
  Stock: "stock",
  Manufacturing: "manufacturing",
  // Stock Trade spans buying + selling — gated per item, so leave it open.
  "Stock Trade": null,
  Accounts: "accounts",
  CRM: "crm",
  // Dealership (DMS) split into themed sub-sections, all gated on the dms area.
  Dealership: "dms",
  "Service & Workshop": "dms",
  Aftersales: "dms",
  Subsidies: "dms",
};

// Which vertical module each nav group belongs to (null = always-on core).
const HEADING_MODULE: Record<string, ModuleId | null> = {
  Dashboards: null,
  Requests: null,
  "My Workspace": null,
  "My Dealership": null,
  "My CRM": "dms",
  Stock: "erp",
  Manufacturing: "erp",
  "Stock Trade": "erp",
  Accounts: "erp",
  CRM: "dms",
  Dealership: "dms",
  "Service & Workshop": "dms",
  Aftersales: "dms",
  Subsidies: "dms",
  Settings: null,
};

export type NavItem = {
  href: string;
  label: string;
  icon: React.ElementType;
  // Optional per-item permission gate (for groups that span areas, e.g. Trade).
  area?: Area;
  // Optional finer gate: a feature within the group's area. Hidden unless the
  // role is granted this feature (e.g. Production sees Stock but not the ledger).
  feature?: Feature;
  // Extra path prefixes that also mark this item active (e.g. a module whose
  // tabs live under different routes).
  altHrefs?: string[];
};
type NavGroup = { heading: string; items: NavItem[] };

// Icon for each section row (expanded sidebar: section → indented sub-items).
const HEADING_ICON: Record<string, React.ElementType> = {
  "My Dealership": Building2,
  "My CRM": Contact,
  Dashboards: LayoutDashboard,
  Requests: Inbox,
  "My Workspace": Users,
  Stock: Boxes,
  Manufacturing: Factory,
  "Stock Trade": ShoppingCart,
  Accounts: Wallet,
  CRM: Contact,
  Dealership: Building2,
  "Service & Workshop": Wrench,
  "Warranty Management": ShieldCheck,
  Settings: SlidersHorizontal,
};

const NAV: NavGroup[] = [
  // Dealer-portal section — only visible to DEALER logins (and ADMIN preview),
  // gated on the "portal" area. Dealers are confined here by proxy.ts.
  {
    heading: "My Dealership",
    items: [
      { href: "/portal", label: "Overview", icon: Building2 },
      { href: "/portal/shop", label: "Shop", icon: ShoppingBag },
      { href: "/portal/stock", label: "My Stock", icon: Boxes },
      { href: "/portal/account", label: "Account", icon: Wallet },
      { href: "/portal/customers", label: "My Customers", icon: Users },
      { href: "/portal/warranties", label: "Warranties", icon: ShieldCheck },
      { href: "/portal/network", label: "My Network", icon: Store },
      { href: "/portal/requests", label: "My Requests", icon: ClipboardList },
    ],
  },
  // Dealer CRM workspace — DEALER logins only; data scoped to their dealership.
  {
    heading: "My CRM",
    items: [
      { href: "/crm", label: "Overview", icon: LayoutDashboard },
      { href: "/crm/leads", label: "My Leads", icon: Users },
      { href: "/crm/follow-ups", label: "Follow-ups", icon: CalendarClock },
      { href: "/crm/test-drives", label: "Test Drives", icon: Car },
      { href: "/crm/bookings", label: "Bookings", icon: ClipboardList },
      { href: "/crm/customers", label: "Customers", icon: Contact },
      { href: "/crm/complaints", label: "Support Tickets", icon: MessageSquareWarning },
      { href: "/crm/performance", label: "My Performance", icon: BarChart3 },
      { href: "/crm/salespeople", label: "My Team", icon: UserCog },
      { href: "/crm/dealer-analytics", label: "My Analytics", icon: PieChart },
      { href: "/crm/settings", label: "Settings", icon: SlidersHorizontal },
    ],
  },
  {
    heading: "Dashboards",
    // Overview is for everyone (it reshapes per role); each deep dashboard is
    // gated on its module area, so a role only sees the dashboards it can access.
    items: [
      { href: "/", label: "Overview", icon: LayoutDashboard },
      { href: "/dashboards/inventory", label: "Inventory & Supply", icon: Gauge, area: "stock" },
      { href: "/dashboards/manufacturing", label: "Manufacturing", icon: Factory, area: "manufacturing" },
      { href: "/dashboards/vehicles", label: "Vehicle Lifecycle", icon: Car, area: "dms" },
      { href: "/dashboards/network", label: "Dealer & Aftersales", icon: Building2, area: "dms" },
    ],
  },
  {
    // Requests & approvals inbox — ask a team to do something, approve what's
    // waiting on you, track what you raised. Open to everyone.
    heading: "Requests",
    items: [{ href: "/approvals", label: "My Inbox", icon: Inbox }],
  },
  {
    // Self-service — a staff member's own team info (members, leads, store).
    heading: "My Workspace",
    items: [
      { href: "/account/department", label: "My Department", icon: Building2 },
    ],
  },
  {
    // One Stock section, ordered along the manager's flow: masters →
    // traceability → locations → operations → control.
    heading: "Stock",
    items: [
      { href: "/stock/items", label: "Central Items", icon: Package, feature: "stock:masters" },
      // Product-level Items — hidden for now (client: manage at Central level
      // only). Routes still exist under /stock/product-items; re-enable here when
      // the product tier is wanted back.
      // { href: "/stock/product-items", label: "Product-level Items", icon: PackagePlus },
      { href: "/stock/products", label: "Products", icon: PackageCheck, feature: "stock:masters" },
      // Batches & Serial Numbers are managed through Stock Entry (per unit on
      // receipt), not as standalone masters — their pages still exist by URL.
      { href: "/stock/warehouses", label: "Warehouses", icon: Warehouse, feature: "stock:masters" },
      {
        href: "/stock/item-requests",
        label: "Distribution",
        icon: Share2,
        altHrefs: ["/stock/allocation"],
        feature: "stock:distribution",
      },
      { href: "/stock/stock-entry", label: "Stock Entry", icon: ArrowLeftRight, feature: "stock:operations" },
      { href: "/stock/reconciliation", label: "Reconciliation", icon: ClipboardCheck, feature: "stock:operations" },
      { href: "/stock/ledger", label: "Stock Ledger", icon: ScrollText, feature: "stock:control" },
      { href: "/stock/balance", label: "Stock Balance", icon: Scale, feature: "stock:control" },
      { href: "/stock/low-stock", label: "Low Stock Alerts", icon: TriangleAlert, feature: "stock:control" },
    ],
  },
  {
    heading: "Manufacturing",
    items: [
      { href: "/manufacturing/bom", label: "BOM", icon: Layers },
      { href: "/manufacturing/material-planning", label: "Material Planning", icon: ClipboardList },
      { href: "/manufacturing/production-stores", label: "Production Teams", icon: Users },
      { href: "/manufacturing/allocations", label: "Distribution", icon: Share2 },
      { href: "/manufacturing/work-order", label: "Work Order", icon: Factory },
      { href: "/manufacturing/finished-goods", label: "Finished Goods", icon: PackageCheck },
      { href: "/manufacturing/build-requests", label: "Build Requests", icon: PackagePlus },
    ],
  },
  {
    heading: "Stock Trade",
    items: [
      { href: "/buying/suppliers", label: "Suppliers", icon: Truck, area: "buying" },
      { href: "/buying/purchase-requisition", label: "Purchase Requisition", icon: ClipboardList, area: "buying" },
      { href: "/buying/purchase-order", label: "Purchase Order", icon: ShoppingCart, area: "buying" },
      { href: "/buying/purchase-receipt", label: "Purchase Receipt", icon: PackageCheck, area: "buying" },
      { href: "/selling/customers", label: "Independent Customer", icon: Users, area: "selling" },
      // Sales Order & Delivery Note hidden — client doesn't use them (they sell
      // through dealers/distributors, not direct sales orders). Code kept.
      // { href: "/selling/sales-order", label: "Sales Order", icon: ShoppingBag, area: "selling" },
      // { href: "/selling/delivery-note", label: "Delivery Note", icon: Send, area: "selling" },
    ],
  },
  {
    heading: "Accounts",
    items: [
      { href: "/accounts/chart", label: "Chart of Accounts", icon: BookOpen },
      { href: "/accounts/sales-invoice", label: "Sales Invoice", icon: FileText },
      { href: "/accounts/purchase-invoice", label: "Purchase Invoice", icon: ReceiptText },
      { href: "/accounts/payment-entry", label: "Payment Entry", icon: Wallet },
      { href: "/accounts/general-ledger", label: "General Ledger", icon: BookOpenCheck },
      { href: "/accounts/trial-balance", label: "Trial Balance", icon: Calculator },
      { href: "/accounts/audit-log", label: "Audit Log", icon: History },
    ],
  },
  {
    heading: "CRM",
    items: [
      { href: "/crm", label: "Overview", icon: LayoutDashboard },
      { href: "/crm/leads", label: "Leads", icon: Users },
      { href: "/crm/customers", label: "Customers", icon: Contact },
      { href: "/crm/follow-ups", label: "Follow-ups", icon: CalendarClock },
      { href: "/crm/test-drives", label: "Test Drives", icon: Car },
      { href: "/crm/bookings", label: "Bookings", icon: ClipboardList },
      { href: "/crm/complaints", label: "Support Tickets", icon: MessageSquareWarning },
      { href: "/crm/routing", label: "Lead Routing", icon: Route },
      { href: "/crm/performance", label: "Dealer Performance", icon: BarChart3 },
      { href: "/crm/salespeople", label: "Salespeople", icon: UserCog },
      { href: "/crm/analytics", label: "Network Analytics", icon: PieChart },
      { href: "/crm/dealer-analytics", label: "Dealer Analytics", icon: BarChart3 },
      { href: "/crm/coverage", label: "Network Coverage", icon: Workflow },
      { href: "/crm/settings", label: "CRM Settings", icon: SlidersHorizontal },
    ],
  },
  {
    heading: "Dealership",
    items: [
      { href: "/dms/vehicles", label: "Vehicles", icon: Car, feature: "dms:catalog" },
      { href: "/dms/dealers", label: "Dealers & distributors", icon: Building2, feature: "dms:catalog" },
      { href: "/dms/customers", label: "Customers", icon: Users, feature: "dms:catalog" },
      { href: "/dms/parts", label: "Parts & Accessories", icon: Puzzle, feature: "dms:catalog" },
      { href: "/dms/dealer-stock", label: "Dealer Stock", icon: Boxes, feature: "dms:stock" },
      { href: "/dms/allocation", label: "FIFO Allocation", icon: Workflow, feature: "dms:stock" },
    ],
  },
  {
    heading: "Service & Workshop",
    items: [
      { href: "/dms/service-appointments", label: "Appointments", icon: CalendarClock, feature: "dms:service" },
      { href: "/dms/job-cards", label: "Job Cards", icon: Wrench, feature: "dms:service" },
      { href: "/dms/technicians", label: "Technicians", icon: HardHat, feature: "dms:service" },
      { href: "/dms/service-bays", label: "Service Bays", icon: LayoutGrid, feature: "dms:service" },
    ],
  },
  {
    heading: "Warranty Management",
    items: [
      { href: "/dms/warranties/analytics", label: "Reports", icon: BarChart3, feature: "dms:aftersales" },
      { href: "/dms/warranties", label: "Warranties", icon: ShieldCheck, feature: "dms:aftersales" },
      { href: "/dms/warranties/plans", label: "Warranty Plans", icon: Layers, feature: "dms:aftersales" },
      { href: "/dms/warranties/eligibility", label: "Eligibility Check", icon: ClipboardCheck, feature: "dms:aftersales" },
      { href: "/dms/warranty-claims", label: "Warranty Claims", icon: FileWarning, feature: "dms:aftersales" },
      { href: "/dms/warranties/fault-codes", label: "Fault Codes", icon: Wrench, feature: "dms:aftersales" },
    ],
  },
  // Out of scope for the current phase — hidden for now, to be brought back in a
  // later phase. Recalls + the whole Subsidy area (schemes + claims).
  // {
  //   heading: "Aftersales",
  //   items: [
  //     { href: "/dms/recalls", label: "Recalls", icon: Megaphone, feature: "dms:aftersales" },
  //     { href: "/dms/subsidy-schemes", label: "Subsidy Schemes", icon: BadgePercent, feature: "dms:aftersales" },
  //     { href: "/dms/subsidy-claims", label: "Subsidy Claims", icon: BadgeIndianRupee, feature: "dms:aftersales" },
  //   ],
  // },
  {
    heading: "Settings",
    items: [
      { href: "/settings/users", label: "Users", icon: UserCog },
      { href: "/settings/departments", label: "Departments", icon: Users },
      { href: "/settings/roles", label: "Role Access", icon: ShieldCheck },
      { href: "/settings/pdi-checklist", label: "PDI Checklist", icon: ClipboardCheck },
    ],
  },
];

// Nav sections hidden from the sidebar for now (manager's call — not needed
// yet). The pages/routes still exist and GL postings from deliveries & job
// cards keep flowing; this only removes the menu group. Remove a heading from
// this set to show it again.
// "Service & Workshop" and "Subsidies" are parked for a later phase (to be sold
// as add-on modules) — hidden here, fully built underneath.
const HIDDEN_HEADINGS = new Set<string>([
  "Accounts",
  "Service & Workshop",
  "Subsidies",
]);

function matchesHref(pathname: string, href: string) {
  // Section-root links that are a prefix of their own siblings (the top-level
  // Overview and the Stock overview) only light up on an exact match, so they
  // don't stay highlighted across every child page.
  if (href === "/" || href === "/stock" || href === "/crm" || href === "/portal") return pathname === href;
  return pathname === href || pathname.startsWith(href + "/");
}

// Every nav href, used to resolve the single best (most-specific) match so a
// section root (e.g. "/dms/warranties" Active Warranties) never stays lit while
// a child item ("/dms/warranties/plans") is the real page.
const ALL_HREFS = NAV.flatMap((g) => g.items.map((i) => i.href));

function isActive(pathname: string, item: NavItem) {
  const self =
    matchesHref(pathname, item.href) ||
    (item.altHrefs ?? []).some((h) => matchesHref(pathname, h));
  if (!self) return false;
  // Suppress this item if a more specific sibling (a longer child href) also
  // matches the current path — the deepest match wins.
  const childWins = ALL_HREFS.some(
    (h) => h.startsWith(item.href + "/") && matchesHref(pathname, h),
  );
  return !childWins;
}

// Nav groups this role is allowed to see (also feeds the header quick search).
// `nav` is the user's effective navigable areas from the editable role matrix;
// omit it to fall back to role defaults.
export function visibleNavGroups(
  role: Role,
  nav?: Area[],
  features?: Feature[],
): NavGroup[] {
  const s = { role, n: nav, f: features };
  // Dealer-portal logins only ever see their own portal section.
  if (role === "DEALER") {
    return NAV.filter((g) => {
      if (HEADING_AREA[g.heading] !== "portal") return false;
      const mod = HEADING_MODULE[g.heading];
      return !mod || isModuleEnabled(mod);
    });
  }
  return NAV.filter((g) => {
    if (HIDDEN_HEADINGS.has(g.heading)) return false;
    const mod = HEADING_MODULE[g.heading];
    if (mod && !isModuleEnabled(mod)) return false;
    if (g.heading === "Settings") return isAdmin(role);
    // Self-service team view — staff only; admins manage teams in Settings.
    if (g.heading === "My Workspace") return !isAdmin(role);
    const area = HEADING_AREA[g.heading];
    // The dealer portal is DEALER-only — never show it to internal roles, even
    // ADMIN/VIEWER who otherwise see every area. (DEALER returned above.)
    if (area === "portal") return false;
    return area === null || sessionCanNav(s, area);
  })
    // Drop items the role can't access (for area-spanning groups like Trade),
    // then drop any group left with nothing visible.
    .map((g) => ({
      ...g,
      items: g.items
        .filter((it) => !it.area || sessionCanNav(s, it.area))
        // Finer gate: hide feature-screens the role isn't granted within the area.
        .filter((it) => !it.feature || sessionCanNavFeature(s, it.feature))
        // A production login only ever sees its own team — call it "My Production".
        .map((it) =>
          it.href === "/manufacturing/production-stores" && role === "PRODUCTION"
            ? { ...it, label: "My Production" }
            : it,
        ),
    }))
    .filter((g) => g.items.length > 0);
}

export function SidebarNav({
  role,
  nav,
  features,
  collapsed = false,
  onToggleCollapse,
  onNavigate,
  user,
}: {
  /** Signed-in user, shown as a profile row at the bottom. */
  user?: { name: string; email?: string; role: Role; avatarUrl?: string };
  role: Role;
  nav?: Area[];
  features?: Feature[];
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  // Dealer staff below owner / manager have nothing to manage in Settings, and
  // dealership analytics is for the owner / manager too.
  const { data: crmMe } = useCrmMe(role === "DEALER" || role === "CRM");
  // A Seeka sales manager doesn't configure the network (coverage, CRM settings are central's).
  const CENTRAL_ONLY = new Set(["/crm/coverage", "/crm/settings"]);
  const groups = visibleNavGroups(role, nav, features).map((g) =>
    role === "DEALER" && crmMe && !crmMe.canApproveDiscount
      ? { ...g, items: g.items.filter((i) => i.href !== "/crm/settings" && i.href !== "/crm/dealer-analytics" && i.href !== "/crm/salespeople") }
      : role === "CRM" && crmMe?.level === "region"
        ? { ...g, items: g.items.filter((i) => !CENTRAL_ONLY.has(i.href)) }
        : g,
  );

  // Explicit open/closed overrides per section (expanded mode). A section with
  // no override defaults to open when it contains the active route.
  const [open, setOpen] = useState<Record<string, boolean>>({});

  // Active rows: soft tint plus a bar on the sidebar's right edge.
  const activeRow =
    "bg-primary/[0.07] font-semibold text-primary after:absolute after:top-0 after:bottom-0 after:-right-3 after:w-[3px] after:rounded-l-full after:bg-primary";

  // A sub-item: indented under its section, with a small bullet.
  function NavLink({ item }: { item: NavItem }) {
    const active = isActive(pathname, item);
    return (
      <Link
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(
          "relative flex items-center gap-3 rounded-md py-[7px] pr-3 pl-10 text-[13.5px] transition-colors",
          active
            ? activeRow
            : "font-medium text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground",
        )}
      >
        <span
          className={cn(
            "size-[5px] shrink-0 rounded-full",
            active ? "bg-primary" : "bg-sidebar-foreground/40",
          )}
        />
        {item.label}
      </Link>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <Link
        href="/"
        onClick={onNavigate}
        className={cn(
          "flex h-[72px] shrink-0 items-center",
          collapsed ? "justify-center px-0" : "gap-2.5 px-5",
        )}
      >
        {collapsed ? (
          <Image
            src="/brand/seeka-mark.png"
            alt="Seeka Motors"
            width={36}
            height={36}
            className="size-9"
            priority
          />
        ) : (
          <>
            <Image
              src="/brand/seeka-logo.png"
              alt="Seeka Motors"
              width={600}
              height={307}
              className="h-11 w-auto"
              priority
            />
            <span className="border-l border-sidebar-border pl-2.5 text-[10.5px] leading-tight font-semibold tracking-wide text-muted-foreground">
              EV Dealer
              <br />
              Network
            </span>
          </>
        )}
      </Link>

      <nav
        className={cn(
          "min-h-0 flex-1 overflow-y-auto py-2",
          collapsed ? "px-2" : "px-3",
        )}
      >
        {collapsed
          ? // Rail mode — flat icons with tooltips.
            groups.map((group, gi) => (
              <div key={group.heading} className="mb-5">
                {gi > 0 && (
                  <div className="mx-1 mb-2 border-t border-sidebar-border/60" />
                )}
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = isActive(pathname, item);
                    const Icon = item.icon;
                    return (
                      <Tooltip key={item.href}>
                        <TooltipTrigger asChild>
                          <Link
                            href={item.href}
                            onClick={onNavigate}
                            aria-current={active ? "page" : undefined}
                            className={cn(
                              "flex items-center justify-center rounded-lg p-2.5 text-sm transition-colors",
                              active
                                ? "bg-primary/[0.08] font-medium text-primary"
                                : "text-muted-foreground hover:bg-accent hover:text-foreground",
                            )}
                          >
                            <Icon className="size-4 shrink-0" />
                          </Link>
                        </TooltipTrigger>
                        <TooltipContent side="right">
                          {item.label}
                        </TooltipContent>
                      </Tooltip>
                    );
                  })}
                </div>
              </div>
            ))
          : // Expanded mode — every section is a collapsible dropdown.
            groups.map((group) => {
              const containsActive = group.items.some((i) =>
                isActive(pathname, i),
              );
              const isOpen = open[group.heading] ?? containsActive;
              const HeadingIcon = HEADING_ICON[group.heading] ?? LayoutGrid;
              const rowClass =
                "relative flex w-full items-center gap-3 rounded-md px-3 py-2 text-[14px] transition-colors";
              // A one-screen section is just a link (no dropdown).
              if (group.items.length === 1) {
                const only = group.items[0];
                return (
                  <div key={group.heading} className="mb-0.5">
                    <Link
                      href={only.href}
                      onClick={onNavigate}
                      aria-current={containsActive ? "page" : undefined}
                      className={cn(
                        rowClass,
                        containsActive
                          ? activeRow
                          : "font-medium text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground",
                      )}
                    >
                      <HeadingIcon className={cn("size-[18px] shrink-0", containsActive ? "text-primary" : "text-sidebar-foreground/60")} />
                      {group.heading}
                    </Link>
                  </div>
                );
              }
              return (
                <div key={group.heading} className="mb-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setOpen((o) => ({ ...o, [group.heading]: !isOpen }))
                    }
                    aria-expanded={isOpen}
                    className={cn(
                      rowClass,
                      "justify-between",
                      containsActive
                        ? "font-semibold text-primary"
                        : "font-medium text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground",
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <HeadingIcon className={cn("size-[18px] shrink-0", containsActive ? "text-primary" : "text-sidebar-foreground/60")} />
                      {group.heading}
                    </span>
                    <ChevronDown
                      className={cn(
                        "size-4 text-sidebar-foreground/50 transition-transform duration-200",
                        isOpen ? "rotate-180" : "rotate-0",
                      )}
                    />
                  </button>
                  <div
                    className={cn(
                      "grid transition-all duration-200",
                      isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
                    )}
                  >
                    <div className="overflow-hidden">
                      <div className="space-y-0.5 pt-0.5 pb-1">
                        {group.items.map((item) => (
                          <NavLink key={item.href} item={item} />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
      </nav>

      {user && (
        <div className={cn("border-t border-sidebar-border", collapsed ? "p-2" : "px-3 pt-3 pb-1")}>
          <UserMenu {...user} variant={collapsed ? "rail" : "sidebar"} />
        </div>
      )}

      {onToggleCollapse && (
        <div className={cn("p-2", !user && "border-t border-sidebar-border")}>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "flex w-full items-center rounded-md text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
              collapsed ? "justify-center p-2.5" : "gap-2.5 px-3 py-2",
            )}
          >
            {collapsed ? (
              <PanelLeft className="size-4" />
            ) : (
              <>
                <PanelLeftClose className="size-4" />
                Collapse
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
