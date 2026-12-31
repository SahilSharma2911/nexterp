"use client";

import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";

// The one card frame for analytics panels: title + short subtitle on the left,
// an optional action on the right, the chart / table below. `h-full` so cards
// sharing a grid row line up; `flush` drops the body padding for tables.
export function ChartCard({
  title,
  sub,
  action,
  children,
  footer,
  flush,
  className,
  bodyClassName,
}: {
  title: string;
  sub?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  flush?: boolean;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <Card className={cn("h-full min-w-0 gap-0 py-0", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 border-b px-4 py-3">
        <div className="min-w-0">
          <h3 className="text-sm leading-tight font-semibold">{title}</h3>
          {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
        </div>
        {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
      </div>
      <CardContent className={cn("flex min-h-0 flex-1 flex-col", flush ? "p-0" : "p-4", bodyClassName)}>{children}</CardContent>
      {footer && <div className="border-t px-4 py-2.5 text-xs text-muted-foreground">{footer}</div>}
    </Card>
  );
}

/** Centred empty state for a chart card — icon, one line, optional link / button. */
export function ChartEmpty({
  icon: Icon,
  children,
  action,
  className,
}: {
  icon?: React.ElementType;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-h-40 flex-1 flex-col items-center justify-center gap-2 px-4 py-8 text-center", className)}>
      {Icon && (
        <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon className="size-5" />
        </span>
      )}
      <p className="max-w-64 text-sm text-muted-foreground">{children}</p>
      {action}
    </div>
  );
}
