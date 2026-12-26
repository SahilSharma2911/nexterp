import {
  CarFront,
  Cog,
  BatteryCharging,
  Zap,
  Cpu,
  Plug,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

// Display metadata per warranty component: the friendly name the manager's
// mockup uses, a one-line description, an icon, and a colour used by the
// coverage rows, the timeline bars and the legend.
export type CoverageMeta = {
  name: string;
  desc: string;
  icon: LucideIcon;
  text: string; // text colour class
  bar: string; // bar / dot background class
  soft: string; // soft chip background
  hex: string; // for the legend dot (matches `bar`)
};

export const COVERAGE_META: Record<string, CoverageMeta> = {
  VEHICLE: {
    name: "Bumper-to-Bumper",
    desc: "Covers most vehicle components.",
    icon: CarFront,
    text: "text-blue-600 dark:text-blue-400",
    bar: "bg-blue-500",
    soft: "bg-blue-50 dark:bg-blue-500/10",
    hex: "#3b82f6",
  },
  POWERTRAIN: {
    name: "Powertrain",
    desc: "Covers motor, gearbox & drivetrain.",
    icon: Cog,
    text: "text-emerald-600 dark:text-emerald-400",
    bar: "bg-emerald-500",
    soft: "bg-emerald-50 dark:bg-emerald-500/10",
    hex: "#10b981",
  },
  BATTERY: {
    name: "Battery",
    desc: "High voltage battery warranty.",
    icon: BatteryCharging,
    text: "text-violet-600 dark:text-violet-400",
    bar: "bg-violet-500",
    soft: "bg-violet-50 dark:bg-violet-500/10",
    hex: "#8b5cf6",
  },
  MOTOR: {
    name: "Motor",
    desc: "Electric motor & inverter coverage.",
    icon: Zap,
    text: "text-amber-600 dark:text-amber-400",
    bar: "bg-amber-500",
    soft: "bg-amber-50 dark:bg-amber-500/10",
    hex: "#f59e0b",
  },
  CONTROLLER: {
    name: "Controller",
    desc: "Motor controller & electronics.",
    icon: Cpu,
    text: "text-sky-600 dark:text-sky-400",
    bar: "bg-sky-500",
    soft: "bg-sky-50 dark:bg-sky-500/10",
    hex: "#0ea5e9",
  },
  CHARGER: {
    name: "On-board Charger",
    desc: "Charger unit coverage.",
    icon: Plug,
    text: "text-rose-600 dark:text-rose-400",
    bar: "bg-rose-500",
    soft: "bg-rose-50 dark:bg-rose-500/10",
    hex: "#f43f5e",
  },
  CORROSION: {
    name: "Corrosion Perforation",
    desc: "Body corrosion perforation.",
    icon: ShieldCheck,
    text: "text-teal-600 dark:text-teal-400",
    bar: "bg-teal-500",
    soft: "bg-teal-50 dark:bg-teal-500/10",
    hex: "#14b8a6",
  },
};

export function coverageMeta(component: string): CoverageMeta {
  return (
    COVERAGE_META[component] ?? {
      name: component,
      desc: "Coverage.",
      icon: ShieldCheck,
      text: "text-slate-600 dark:text-slate-400",
      bar: "bg-slate-500",
      soft: "bg-slate-100 dark:bg-slate-500/10",
      hex: "#64748b",
    }
  );
}

// "3 Years", "18 mo" — whole years when it divides evenly, else months.
export function yearsLabel(months: number): string {
  return months % 12 === 0
    ? `${months / 12} Year${months === 12 ? "" : "s"}`
    : `${months} mo`;
}

export function kmLabel(km: number | null | undefined): string {
  return km ? `${km.toLocaleString("en-IN")} km` : "Unlimited km";
}

// "3 Years / 60,000 km"
export function coverageLabel(months: number, km: number | null): string {
  return `${yearsLabel(months)} / ${kmLabel(km)}`;
}
