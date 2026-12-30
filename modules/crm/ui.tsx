"use client";

import Link from "next/link";

import { Banknote, BadgeCheck, CheckCircle2, ClipboardCheck, FileText, Gift, IdCard, Mail, MessageCircle, MessageSquare, Phone, ShieldCheck, Wrench, MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { missingCustomerDetails } from "@/lib/crm-rules";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// Shared CRM visuals (dmsjoy-style): initials avatars, the booking → delivery
// stage pipeline, the customer-journey steps and channel icons.

const AVATAR = [
  "bg-blue-100 text-blue-700", "bg-violet-100 text-violet-700", "bg-emerald-100 text-emerald-700",
  "bg-orange-100 text-orange-700", "bg-cyan-100 text-cyan-700", "bg-rose-100 text-rose-700",
];

export type RowAction = {
  label: string;
  icon?: React.ElementType;
  /** Navigate here… */
  href?: string;
  /** …or run this. */
  onSelect?: () => void;
  destructive?: boolean;
  /** Draw a divider above this item. */
  separator?: boolean;
};

/**
 * The ⋯ menu at the end of a list row. Lives in a sticky right-hand cell
 * (className "row-actions" on the th / td) so it stays put while the rest of
 * a wide table scrolls. Clicks don't bubble to clickable rows.
 */
export function RowActions({ label, actions }: { label: string; actions: (RowAction | false | null | undefined)[] }) {
  const items = actions.filter(Boolean) as RowAction[];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${label}`} onClick={(e) => e.stopPropagation()}>
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44" onClick={(e) => e.stopPropagation()}>
        {items.map((a, i) => {
          const Icon = a.icon;
          const body = <>{Icon && <Icon className="size-4" />}{a.label}</>;
          return (
            <span key={a.label + i} className="contents">
              {a.separator && i > 0 && <DropdownMenuSeparator />}
              {a.href ? (
                <DropdownMenuItem asChild variant={a.destructive ? "destructive" : "default"}>
                  <Link href={a.href}>{body}</Link>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem variant={a.destructive ? "destructive" : "default"} onSelect={() => a.onSelect?.()}>
                  {body}
                </DropdownMenuItem>
              )}
            </span>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** On/off quick filter in a list toolbar (e.g. "Awaiting acceptance"). */
export function FilterChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "h-9 rounded-lg border px-3 text-sm font-medium transition-colors",
        on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card text-foreground/80 hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

/** Placeholder rows while a list loads — so "nothing found" never flashes first. */
export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <div className="size-8 shrink-0 animate-pulse rounded-full bg-muted" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 w-1/3 animate-pulse rounded bg-muted" />
            <div className="h-2.5 w-1/5 animate-pulse rounded bg-muted" />
          </div>
          <div className="h-5 w-16 animate-pulse rounded-full bg-muted" />
        </div>
      ))}
    </div>
  );
}

export function InitialsAvatar({ name, className }: { name: string; className?: string }) {
  const parts = name.trim().split(/\s+/);
  const initials = ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : parts[0]?.[1] ?? "")).toUpperCase();
  const hue = [...name].reduce((t, c) => t + c.charCodeAt(0), 0) % AVATAR.length;
  return (
    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold", AVATAR[hue], className)}>
      {initials || "?"}
    </span>
  );
}

/** "5 min ago", "3 h ago", "2 d ago". */
export function timeAgo(iso: string): string {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

const STAGE_ICON: Record<string, React.ElementType> = {
  CONFIRMED: ClipboardCheck, KYC: IdCard, FINANCE: Banknote, INSURANCE: ShieldCheck, REGISTRATION: FileText,
  PDI: Wrench, READY: Gift, DELIVERED: CheckCircle2,
};
const STAGE_TINT = [
  "bg-blue-50 text-blue-600 ring-blue-100", "bg-emerald-50 text-emerald-600 ring-emerald-100",
  "bg-cyan-50 text-cyan-600 ring-cyan-100", "bg-orange-50 text-orange-500 ring-orange-100",
  "bg-violet-50 text-violet-600 ring-violet-100", "bg-indigo-50 text-indigo-600 ring-indigo-100",
  "bg-pink-50 text-pink-600 ring-pink-100", "bg-emerald-50 text-emerald-600 ring-emerald-100",
];

/** Booking → delivery stages as round icons on a dashed line, with counts and share. */
export function StagePipeline({
  stages, total, active, onSelect, hrefFor,
}: {
  stages: { key: string; label: string; count: number }[];
  total: number;
  /** The stage currently filtering the list below (highlighted). */
  active?: string | null;
  /** Click a stage to filter by it (click again to clear)… */
  onSelect?: (key: string | null) => void;
  /** …or to open a page listing it. */
  hrefFor?: (key: string) => string;
}) {
  return (
    <div className="relative">
      <div className="absolute top-5 right-[6%] left-[6%] hidden border-t border-dashed border-muted-foreground/30 sm:block" />
      <ol className="relative grid grid-cols-4 gap-y-4 sm:grid-cols-8">
        {stages.map((s, i) => {
          const Icon = STAGE_ICON[s.key] ?? BadgeCheck;
          return (
            <li key={s.key} className="flex">
              <StageCell
                className={cn(
                  "flex w-full flex-col items-center rounded-xl px-1 py-1.5 text-center",
                  (onSelect || hrefFor) && "cursor-pointer transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-primary",
                  active === s.key && "bg-primary/10 ring-1 ring-primary/40",
                )}
                href={hrefFor?.(s.key)}
                onClick={onSelect ? () => onSelect(active === s.key ? null : s.key) : undefined}
                label={`${s.label}: ${s.count} bookings`}
                pressed={onSelect ? active === s.key : undefined}
              >
                <span className={cn("flex size-10 items-center justify-center rounded-full ring-4", STAGE_TINT[i % STAGE_TINT.length])}>
                  <Icon className="size-5" />
                </span>
                <span className="mt-2 text-xs leading-tight text-muted-foreground">{s.label}</span>
                <span className="text-base font-semibold tabular-nums">{s.count}</span>
                <span className="text-[11px] text-muted-foreground">{total ? `${Math.round((s.count / total) * 1000) / 10}%` : "—"}</span>
              </StageCell>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function StageCell({
  href, onClick, className, label, pressed, children,
}: { href?: string; onClick?: () => void; className: string; label: string; pressed?: boolean; children: React.ReactNode }) {
  if (href) return <Link href={href} className={className} aria-label={label}>{children}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={className} aria-label={label} aria-pressed={pressed}>{children}</button>;
  return <span className={className}>{children}</span>;
}

const STATE_RING: Record<string, string> = {
  done: "bg-emerald-50 text-emerald-600 ring-emerald-100",
  pending: "bg-muted text-muted-foreground ring-muted",
  na: "bg-muted/50 text-muted-foreground/50 ring-transparent",
  blocked: "bg-rose-50 text-rose-600 ring-rose-100",
};

/** One booking's progress: the same round stage icons, coloured by state. */
export function StageTracker({ stages }: { stages: { key: string; label: string; state: string; note?: string }[] }) {
  return (
    <div className="relative">
      <div className="absolute top-5 right-[6%] left-[6%] hidden border-t border-dashed border-muted-foreground/30 sm:block" />
      <ol className="relative grid grid-cols-4 gap-y-4 sm:grid-cols-8">
        {stages.map((s) => {
          const Icon = STAGE_ICON[s.key] ?? BadgeCheck;
          return (
            <li key={s.key} className="flex flex-col items-center px-1 text-center">
              <span className={cn("flex size-10 items-center justify-center rounded-full ring-4", STATE_RING[s.state] ?? STATE_RING.pending)}>
                <Icon className="size-5" />
              </span>
              <span className={cn("mt-2 text-xs leading-tight", s.state === "done" ? "font-medium" : s.state === "blocked" ? "font-medium text-rose-600" : "text-muted-foreground")}>
                {s.label}
              </span>
              {s.note && <span className="line-clamp-2 text-[11px] text-muted-foreground">{s.note}</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Customer journey as connected steps — each bar shows what share of leads got that far. */
export function JourneySteps({ steps }: { steps: { key: string; label: string; count: number; pct: number }[] }) {
  return (
    <ol className="grid gap-2 sm:grid-cols-7">
      {steps.map((s, i) => (
        <li key={s.key} className="rounded-xl border bg-card p-3">
          <p className="text-xs text-muted-foreground">{i + 1}. {s.label}</p>
          <p className="text-xl font-semibold tabular-nums">{s.count}</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(s.pct, s.count ? 3 : 0)}%` }} />
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">{i === 0 ? "all leads" : `${s.pct}% of leads`}</p>
        </li>
      ))}
    </ol>
  );
}

const CHANNEL: Record<string, { icon: React.ElementType; tint: string; label: string }> = {
  WHATSAPP: { icon: MessageCircle, tint: "bg-emerald-50 text-emerald-600", label: "WhatsApp" },
  SMS: { icon: MessageSquare, tint: "bg-violet-50 text-violet-600", label: "SMS" },
  EMAIL: { icon: Mail, tint: "bg-rose-50 text-rose-600", label: "Email" },
  CALL: { icon: Phone, tint: "bg-amber-50 text-amber-600", label: "Call" },
};

export function ChannelIcon({ channel, className }: { channel: string; className?: string }) {
  const c = CHANNEL[channel.toUpperCase()] ?? CHANNEL.CALL;
  const Icon = c.icon;
  return (
    <span title={c.label} className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", c.tint, className)}>
      <Icon className="size-4" />
    </span>
  );
}

/**
 * Warning when a customer is missing contact details a booking, delivery and
 * warranty need (common for website / ad leads). Renders nothing when complete.
 */
export function MissingDetailsNotice({
  customer,
  action,
}: {
  customer: { name?: string | null; mobile?: string | null; email?: string | null; pinCode?: string | null };
  action?: React.ReactNode;
}) {
  const missing = missingCustomerDetails(customer);
  if (!missing.length) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
      <span>
        <span className="font-semibold">Details incomplete</span> — add the customer&apos;s {missing.join(", ")}. A booking
        can&apos;t be made without them (they&apos;re needed for delivery and warranty).
      </span>
      {action}
    </div>
  );
}

/**
 * Click handler that opens a row's record — unless the click was on something
 * interactive inside the row (a button, link, menu, input), which keeps its own job.
 */
export function openRow(go: (href: string) => void, href: string | null | undefined) {
  return (e: React.MouseEvent) => {
    if (!href) return;
    if ((e.target as HTMLElement).closest("button, a, input, select, textarea, [role=menu], [role=menuitem], [role=combobox]")) return;
    if (e.metaKey || e.ctrlKey) window.open(href, "_blank");
    else go(href);
  };
}
