"use client";

import Link from "next/link";
import {
  Building2,
  Store,
  Users,
  MapPin,
  Car,
  ChevronRight,
  Network,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { Dealer } from "./schema";
import { useDealerNetwork } from "./queries";

function place(d: Dealer) {
  return [d.city, d.state].filter(Boolean).join(", ") || null;
}

// One dealer as a compact clickable row (used nested under a distributor) or as
// a standalone bordered card (used in the independent-dealers grid).
function DealerRow({ d, nested = false }: { d: Dealer; nested?: boolean }) {
  return (
    <Link
      href={`/dms/dealers/${d.id}`}
      className={
        "group flex items-center gap-3 px-3 py-2 hover:bg-muted/50 " +
        (nested ? "" : "rounded-lg border")
      }
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
        <Store className="size-4 text-muted-foreground" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium group-hover:text-primary">
          {d.name}
          {d.disabled && (
            <Badge variant="secondary" className="ml-2 align-middle">
              Disabled
            </Badge>
          )}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          <span className="font-mono">{d.code}</span>
          {place(d) && (
            <>
              {" · "}
              <MapPin className="inline size-3 -translate-y-px" /> {place(d)}
            </>
          )}
        </p>
      </div>
      {d.vehicleCount > 0 && (
        <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
          <Car className="size-3.5" /> {d.vehicleCount}
        </span>
      )}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
    </Link>
  );
}

// Both tabs share one fetch (react-query dedupes). `view` picks which slice of
// the network this instance renders.
export function DealerNetworkView({
  view,
}: {
  view: "distributors" | "independents";
}) {
  const { data, isLoading, isError, error, refetch } = useDealerNetwork();

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-40 w-full" />
        ))}
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 p-10 text-center">
          <p className="font-medium">Couldn&apos;t load the network</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            {error instanceof Error ? error.message : "Something went wrong."}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-1 text-sm font-medium text-primary hover:underline"
          >
            Try again
          </button>
        </CardContent>
      </Card>
    );
  }

  if (view === "distributors") {
    const { distributors } = data;
    if (distributors.length === 0) {
      return (
        <EmptyState
          icon={Building2}
          title="No distributors yet"
          body={
            <>
              Create a distributor from{" "}
              <Link href="/settings/users/new" className="text-primary hover:underline">
                Settings › Users
              </Link>{" "}
              (set Type = Distributor), then place dealers under it here.
            </>
          }
        />
      );
    }
    return (
      <div className="space-y-3">
        {distributors.map(({ distributor: dist, dealers }) => (
          <Card key={dist.id} className="overflow-hidden">
            <Link
              href={`/dms/dealers/${dist.id}`}
              className="group flex items-center gap-3 border-b bg-muted/30 px-4 py-3 hover:bg-muted/50"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                <Building2 className="size-5 text-primary" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 truncate font-semibold group-hover:text-primary">
                  {dist.name}
                  <Badge variant="outline">Distributor</Badge>
                  {dist.disabled && <Badge variant="secondary">Disabled</Badge>}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  <span className="font-mono">{dist.code}</span>
                  {place(dist) && <> · {place(dist)}</>}
                </p>
              </div>
              <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                <Users className="size-3.5" />
                {dealers.length} dealer{dealers.length === 1 ? "" : "s"}
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </Link>
            <CardContent className="p-2">
              {dealers.length === 0 ? (
                <p className="px-2 py-3 text-sm text-muted-foreground">
                  No dealers under this distributor yet.
                </p>
              ) : (
                <div className="divide-y">
                  {dealers.map((d) => (
                    <DealerRow key={d.id} d={d} nested />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  // Independent dealers — not under any distributor.
  const { independents } = data;
  if (independents.length === 0) {
    return (
      <EmptyState
        icon={Store}
        title="No independent dealers"
        body="Every dealer currently sits under a distributor. A dealer with no distributor set shows up here."
      />
    );
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {independents.map((d) => (
        <DealerRow key={d.id} d={d} />
      ))}
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  body,
}: {
  icon: React.ElementType;
  title: string;
  body: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-2 p-12 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-muted">
          <Icon className="size-6 text-muted-foreground" />
        </span>
        <p className="font-medium">{title}</p>
        <p className="max-w-sm text-sm text-muted-foreground">{body}</p>
      </CardContent>
    </Card>
  );
}
