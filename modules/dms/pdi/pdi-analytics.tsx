"use client";

import {
  ClipboardList,
  Loader2,
  CheckCircle2,
  XCircle,
  TriangleAlert,
} from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { usePdiAnalytics } from "./queries";

export function PdiAnalytics() {
  const { data, isLoading } = usePdiAnalytics();

  const items: StatItem[] | undefined = data && [
    {
      label: "In progress",
      value: data.inProgress,
      icon: Loader2,
      color: "orange",
      sub: `${data.scheduled} scheduled · avg ${data.avgProgress}% done`,
    },
    {
      label: "Signed off",
      value: data.signedOff,
      icon: CheckCircle2,
      tone: "positive",
      sub: "cleared for handover",
    },
    {
      label: "Failed",
      value: data.failed,
      icon: XCircle,
      tone: data.failed > 0 ? "negative" : "positive",
      sub: "need re-inspection",
    },
    {
      label: "Open defects",
      value: data.openDefects,
      icon: TriangleAlert,
      tone: data.openDefects > 0 ? "warning" : "positive",
      sub: "across all punch lists",
    },
    {
      label: "Total PDIs",
      value: data.total,
      icon: ClipboardList,
      color: "violet",
      sub: "all time",
    },
  ];

  return <StatCards items={items} loading={isLoading} />;
}
