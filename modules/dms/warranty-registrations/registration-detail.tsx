import Link from "next/link";
import {
  ShieldCheck,
  CalendarRange,
  CheckCircle2,
  ShieldAlert,
  FileText,
  CarFront,
  Edit,
  ArrowRight,
  ShieldPlus,
  FileCheck2,
  MessageCircle,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { fmtDateTime } from "@/lib/format";
import type { WarrantyRegistrationDetail } from "./schema";
import { coverageMeta, coverageLabel, yearsLabel, kmLabel } from "./coverage-meta";
import { WarrantyTimeline } from "./warranty-timeline";

const d = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB") : "—";

export function RegistrationDetail({
  r,
  canWrite,
  basePath = "/dms/warranties",
  certHref: certHrefProp,
  vehicleHref,
  registerHref = "/dms/warranties/register",
  showTermsLink = true,
}: {
  r: WarrantyRegistrationDetail;
  canWrite: boolean;
  /** Base route for breadcrumbs / links (staff `/dms/warranties` vs dealer `/portal/warranties`). */
  basePath?: string;
  /** Certificate route. Defaults to the staff registration certificate page. */
  certHref?: string;
  /** "Edit" target on the customer card. Omit/null to hide the Edit affordance (dealers can't edit). */
  vehicleHref?: string | null;
  /** "Register Warranty" header button target. Null to hide it (dealers don't register from here). */
  registerHref?: string | null;
  /** Show the "View Warranty Terms & Conditions" link under the coverage table. Hidden for dealers. */
  showTermsLink?: boolean;
}) {
  const certHref = certHrefProp ?? `/dms/warranties/registrations/${r.id}/certificate`;
  const active = r.coverages.filter((c) => c.status === "ACTIVE");
  const cancelled = r.status === "VOID";

  const maxMonths = Math.max(0, ...r.coverages.map((c) => c.months));
  const anyUnlimited = r.coverages.some((c) => !c.kmLimit);
  const maxKm = Math.max(0, ...r.coverages.map((c) => c.kmLimit ?? 0));
  const claimable = Math.max(0, ...r.coverages.map((c) => c.claimablePct));
  const nextExpiry = active
    .map((c) => c.expiryDate)
    .sort()
    .at(0);
  const startDate = r.coverages
    .map((c) => c.startDate)
    .sort()
    .at(0);

  // Recent activity, derived from what we store.
  const activities: { icon: LucideIcon; tone: string; text: string; at: string }[] = [
    {
      icon: ShieldCheck,
      tone: "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10",
      text: "Warranty registered at vehicle delivery",
      at: r.deliveryDate,
    },
    {
      icon: FileCheck2,
      tone: "text-blue-600 bg-blue-50 dark:bg-blue-500/10",
      text: `Certificate ${r.certNo} generated`,
      at: r.createdAt,
    },
    ...(r.customerName
      ? [
          {
            icon: UserCheck,
            tone: "text-violet-600 bg-violet-50 dark:bg-violet-500/10",
            text: `Warranty terms accepted by ${r.customerName}`,
            at: r.createdAt,
          },
        ]
      : []),
    ...r.transfers.map((t) => ({
      icon: MessageCircle,
      tone: "text-amber-600 bg-amber-50 dark:bg-amber-500/10",
      text: `Ownership transferred to ${t.toCustomer}`,
      at: t.transferredAt,
    })),
  ]
    .sort((a, b) => +new Date(b.at) - +new Date(a.at))
    .slice(0, 6);

  return (
    <div className="space-y-5">
      {/* Breadcrumb + title */}
      <div>
        <p className="text-xs text-muted-foreground">
          <Link href={basePath} className="hover:underline">
            Warranties
          </Link>{" "}
          <ArrowRight className="inline size-3" /> Warranty Certificate (EV)
        </p>
        <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Warranty Registration at Sale (EV)
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Warranty terms auto-activate at vehicle delivery. Manage and track
              warranty coverage across all components.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" asChild>
              <Link href={certHref}>
                <FileText className="size-4" /> Print Certificate
              </Link>
            </Button>
            {canWrite && registerHref && (
              <Button asChild>
                <Link href={registerHref}>
                  <ShieldPlus className="size-4" /> Register Warranty
                </Link>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Vehicle banner */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-4 p-4">
          <div className="flex items-center gap-4">
            <div className="relative flex size-20 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900">
              <CarFront className="size-10 text-slate-500" />
              <span className="absolute bottom-1 left-1 rounded bg-emerald-500 px-1 text-[9px] font-bold text-white">
                EV
              </span>
            </div>
            <div>
              <p className="flex items-center gap-2 text-lg font-bold">
                {r.vehicle.model}
                <Badge
                  variant="secondary"
                  className="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                >
                  {cancelled ? "Cancelled" : r.vehicle.status === "DELIVERED" ? "Delivered" : r.vehicle.status}
                </Badge>
              </p>
              <p className="text-sm text-muted-foreground">
                {r.vehicle.variant ?? "—"}
              </p>
              <p className="font-mono text-xs text-muted-foreground">
                VIN: {r.vehicle.vin}
              </p>
            </div>
          </div>
          <div className="grid flex-1 grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
            <BannerField label="Customer" value={r.customerName ?? r.vehicle.customerName} />
            <BannerField label="Invoice No." value={r.invoiceNo} />
            <BannerField label="Delivery Date" value={d(r.deliveryDate)} />
            <BannerField
              label="Dealer"
              value={[r.dealer, r.dealerCity].filter(Boolean).join(", ") || null}
            />
            <BannerField
              label="Warranty Start Date"
              value={startDate ? d(startDate) : "—"}
              sub="At delivery"
            />
          </div>
        </CardContent>
      </Card>

      {/* Stat cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Stat
          icon={ShieldCheck}
          tone="text-blue-600 bg-blue-50 dark:bg-blue-500/10"
          label="Total Warranty Plans"
          value={String(r.coverages.length)}
          sub={`${active.length} active`}
        />
        <Stat
          icon={CalendarRange}
          tone="text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10"
          label="Total Coverage"
          value={`${yearsLabel(maxMonths)} / ${anyUnlimited ? "Unlimited" : kmLabel(maxKm)}`}
          sub="Max coverage"
        />
        <Stat
          icon={CheckCircle2}
          tone="text-violet-600 bg-violet-50 dark:bg-violet-500/10"
          label="Claimable Percentage"
          value={`${claimable}%`}
          sub="At registration"
        />
        <Stat
          icon={ShieldAlert}
          tone="text-amber-600 bg-amber-50 dark:bg-amber-500/10"
          label="Next Expiry"
          value={nextExpiry ? d(nextExpiry) : "—"}
          sub="Earliest expiry"
        />
        <Stat
          icon={FileText}
          tone="text-blue-600 bg-blue-50 dark:bg-blue-500/10"
          label="Warranty Certificate"
          value={r.certNo}
          valueClass="text-base"
          sub="View / Download"
          href={certHref}
        />
      </div>

      {/* Coverage table + timeline */}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardContent className="p-0">
            <div className="flex items-center justify-between p-4 pb-2">
              <h2 className="text-sm font-semibold">Warranty Coverage Details</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y bg-muted/30 text-left text-xs text-muted-foreground">
                    <th className="px-4 py-2.5 font-medium">Coverage Type</th>
                    <th className="px-3 py-2.5 font-medium">Coverage</th>
                    <th className="px-3 py-2.5 font-medium">Start Date</th>
                    <th className="px-3 py-2.5 font-medium">End Date / KM</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-3 py-2.5 font-medium">Transferable</th>
                  </tr>
                </thead>
                <tbody>
                  {r.coverages.map((c) => {
                    const m = coverageMeta(c.component);
                    const Icon = m.icon;
                    return (
                      <tr key={c.id} className="border-b last:border-0 align-top">
                        <td className="px-4 py-3">
                          <div className="flex items-start gap-2.5">
                            <span className={`flex size-7 shrink-0 items-center justify-center rounded-md ${m.soft}`}>
                              <Icon className={`size-4 ${m.text}`} />
                            </span>
                            <div className="min-w-0">
                              <p className="font-medium">{m.name}</p>
                              <p className="text-xs text-muted-foreground">{m.desc}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {coverageLabel(c.months, c.kmLimit)}
                          {c.extendedMonths > 0 && (
                            <span className="ml-1 text-xs text-emerald-600">
                              (+{c.extendedMonths}m)
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">
                          {d(c.startDate)}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <p>{d(c.expiryDate)}</p>
                          <p className="text-xs text-muted-foreground">
                            or {kmLabel(c.kmLimit)}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <Badge
                            variant="secondary"
                            className={
                              c.status === "ACTIVE"
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                                : "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                            }
                          >
                            {c.status === "ACTIVE" ? "Active" : "Void"}
                          </Badge>
                        </td>
                        <td className="px-3 py-3">
                          <span className={c.transferable ? "text-emerald-600" : "text-muted-foreground"}>
                            {c.transferable ? "Yes" : "No"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {showTermsLink && (
              <div className="p-3">
                <Button variant="outline" size="sm" className="w-full" asChild>
                  <Link href={certHref}>View Warranty Terms &amp; Conditions</Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <h2 className="mb-3 text-sm font-semibold">Warranty Timeline Overview</h2>
            <WarrantyTimeline coverages={r.coverages} />
          </CardContent>
        </Card>
      </div>

      {/* Customer info · certificate · recent activity */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Customer &amp; Vehicle Information</h2>
              {vehicleHref && (
                <Button variant="outline" size="sm" asChild>
                  <Link href={vehicleHref}>
                    <Edit className="size-3.5" /> Edit
                  </Link>
                </Button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              <BannerField label="Customer Name" value={r.customerName ?? r.vehicle.customerName} />
              <BannerField label="Registration / VIN" value={r.vehicle.vin} />
              <BannerField label="Model" value={r.vehicle.model} />
              <BannerField label="Variant" value={r.vehicle.variant} />
              <BannerField label="Color" value={r.vehicle.color} />
              <BannerField
                label="Battery SoH"
                value={r.vehicle.batterySoH != null ? `${r.vehicle.batterySoH}%` : null}
              />
              <BannerField label="Battery Serial" value={r.vehicle.batterySerial} />
              <BannerField label="Motor Serial" value={r.vehicle.motorSerial} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <h2 className="mb-3 text-sm font-semibold">Warranty Certificate</h2>
            <div className="flex items-center gap-4">
              <div className="flex size-20 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-50 to-emerald-100 ring-4 ring-emerald-500/10 dark:from-emerald-500/10 dark:to-emerald-500/5">
                <ShieldCheck className="size-9 text-emerald-600" />
              </div>
              <div className="min-w-0 space-y-1 text-sm">
                <BannerField label="Certificate No." value={r.certNo} />
                <BannerField label="Issue Date" value={d(r.createdAt)} />
                <BannerField
                  label="Issued By"
                  value={[r.dealer, r.dealerCity].filter(Boolean).join(", ") || null}
                />
              </div>
            </div>
            <Button className="mt-4 w-full" variant="outline" asChild>
              <Link href={certHref}>
                <FileText className="size-4" /> View / Download Certificate
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <h2 className="mb-3 text-sm font-semibold">Recent Activities</h2>
            <ul className="space-y-3">
              {activities.map((a, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className={`flex size-7 shrink-0 items-center justify-center rounded-full ${a.tone}`}>
                    <a.icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">{a.text}</p>
                    <p className="text-xs text-muted-foreground">{fmtDateTime(a.at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

    </div>
  );
}

function BannerField({
  label,
  value,
  sub,
}: {
  label: string;
  value: React.ReactNode;
  sub?: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="truncate text-sm font-medium">{value ?? "—"}</p>
      {sub && <p className="text-[10px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

function Stat({
  icon: Icon,
  tone,
  label,
  value,
  sub,
  href,
  valueClass,
}: {
  icon: LucideIcon;
  tone: string;
  label: string;
  value: string;
  sub: string;
  href?: string;
  valueClass?: string;
}) {
  const body = (
    <Card className={href ? "transition-shadow hover:shadow-md" : ""}>
      <CardContent className="flex items-center gap-3 p-4">
        <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${tone}`}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs text-muted-foreground">{label}</p>
          <p className={`font-bold tabular-nums ${valueClass ?? "text-xl"}`}>{value}</p>
          <p className={`text-[11px] ${href ? "text-primary" : "text-muted-foreground"}`}>
            {sub}
          </p>
        </div>
      </CardContent>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}
