"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { fmtDateTime } from "@/lib/format";
import { errMsg } from "@/modules/crm/use-crm-me";
import type { DupCustomer, DupPair } from "@/lib/services/crm-duplicates";

function Side({ c, label }: { c: DupCustomer; label: string }) {
  return (
    <div className="min-w-0 flex-1 space-y-0.5 rounded-lg border p-3 text-sm">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <Link href={`/crm/customers/${c.id}`} className="font-medium text-primary hover:underline">{c.name}</Link>
      <span className="ml-1 font-mono text-xs text-muted-foreground">{c.code}</span>
      <p>{c.mobile}{c.altMobile ? ` · alt ${c.altMobile}` : ""}</p>
      <p className="text-muted-foreground">{c.email ?? "No email"}</p>
      <p className="text-muted-foreground">{[c.city, c.pinCode].filter(Boolean).join(" · ") || "—"}</p>
      <p className="text-xs text-muted-foreground">{c.leads} lead{c.leads === 1 ? "" : "s"} · source {c.source ?? "—"} · since {fmtDateTime(c.createdAt)}</p>
    </div>
  );
}

export function DuplicatesView() {
  const [pairs, setPairs] = useState<DupPair[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ keep: DupCustomer; merge: DupCustomer } | null>(null);

  useEffect(() => {
    api.get<DupPair[]>("/crm/duplicates").then(({ data }) => setPairs(data)).catch((e) => setError(errMsg(e)));
  }, []);

  async function act(body: Record<string, string>, ok: string) {
    try {
      const { data } = await api.post<DupPair[]>("/crm/duplicates", body);
      setPairs(data);
      toast.success(ok);
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  if (error) return <p className="rounded-lg border p-6 text-sm text-muted-foreground">{error}</p>;
  if (!pairs) return <Skeleton className="h-48 w-full" />;
  if (!pairs.length)
    return <p className="rounded-lg border p-6 text-center text-sm text-muted-foreground">No likely duplicates — the customer master is clean.</p>;

  return (
    <div className="space-y-3">
      {pairs.map((p) => (
        <Card key={`${p.a.id}-${p.b.id}`}>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {p.reasons.map((r) => <Badge key={r} variant="outline" className="border-amber-300 text-amber-700">{r}</Badge>)}
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Side c={p.a} label="Older record" />
              <Side c={p.b} label="Newer record" />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => act({ action: "dismiss", aId: p.a.id, bId: p.b.id }, "Marked as different customers")}>Not the same person</Button>
              <Button size="sm" variant="outline" onClick={() => setConfirm({ keep: p.b, merge: p.a })}>Keep newer</Button>
              <Button size="sm" onClick={() => setConfirm({ keep: p.a, merge: p.b })}>Keep older &amp; merge</Button>
            </div>
          </CardContent>
        </Card>
      ))}
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        confirmLabel="Merge"
        title={<>Merge {confirm?.merge.code} into {confirm?.keep.code}?</>}
        description={
          <>
            All leads, activities, test drives, quotations, bookings and messages of {confirm?.merge.name} move to{" "}
            {confirm?.keep.name}; their mobile is kept as the alternate number. {confirm?.merge.code} is then removed. This
            can&apos;t be undone.
          </>
        }
        onConfirm={async () => {
          if (confirm) await act({ action: "merge", keepId: confirm.keep.id, mergeId: confirm.merge.id }, "Customers merged");
          setConfirm(null);
        }}
      />
    </div>
  );
}
