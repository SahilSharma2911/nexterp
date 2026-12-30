"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { BackLink } from "@/components/back-link";
import { errMsg } from "@/modules/crm/use-crm-me";
import { InitialsAvatar } from "@/modules/crm/ui";
import { METRIC_ORDER, StatusBadge, fmtMetric } from "./manager-target-panel";
import { METRIC_LABELS, type ManagerMetric, type ManagerProgress } from "./manager-target-schema";

type Data = { person: { id: string; name: string }; canEdit: boolean; progress: ManagerProgress };
type Form = Record<ManagerMetric, string>;

const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const HINT: Record<ManagerMetric, string> = {
  leads: "New leads at their dealers",
  bookings: "Bookings made (not cancelled)",
  deliveries: "Bookings delivered",
  bookingValue: "Total booking amount, ₹",
};
const toForm = (p: ManagerProgress): Form =>
  Object.fromEntries(METRIC_ORDER.map((k) => [k, p.target?.[k] != null ? String(p.target[k]) : ""])) as Form;

/** Full-page form: central sets one manager's monthly target. */
export function ManagerTargetForm({ id }: { id: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const period = /^\d{4}-\d{2}$/.test(sp.get("period") ?? "") ? sp.get("period")! : thisMonth();
  const back = `/crm/salespeople/manager/${id}?period=${period}`;
  const [d, setD] = useState<Data | null>(null);
  const [form, setForm] = useState<Form>({ leads: "", bookings: "", deliveries: "", bookingValue: "" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    setD(null);
    api.get<Data>(`/crm/sales-managers/${id}/target?period=${period}`)
      .then(({ data }) => { if (!alive) return; setD(data); setForm(toForm(data.progress)); })
      .catch((e) => alive && setError(errMsg(e, "Sales manager not found")));
    return () => { alive = false; };
  }, [id, period]);

  if (error) return <p className="rounded-lg border p-6 text-sm text-muted-foreground">{error}</p>;
  if (!d) return <Skeleton className="h-96 w-full" />;

  const invalid = METRIC_ORDER.find((k) => form[k].trim() !== "" && (!Number.isFinite(Number(form[k])) || Number(form[k]) < 0 || (k !== "bookingValue" && !Number.isInteger(Number(form[k])))));
  const empty = METRIC_ORDER.every((k) => !form[k].trim() || Number(form[k]) === 0);
  const num = (k: ManagerMetric) => (form[k].trim() === "" ? null : Number(form[k]));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (invalid) return;
    setSaving(true);
    try {
      await api.put(`/crm/sales-managers/${id}/target`, { period, leads: num("leads"), bookings: num("bookings"), deliveries: num("deliveries"), bookingValue: num("bookingValue") });
      toast.success(empty ? `Target cleared for ${period}` : `Target saved for ${d!.person.name}`);
      router.push(back);
    } catch (err) {
      toast.error(errMsg(err, "Couldn't save the target"));
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <BackLink fallbackHref={back} fallbackLabel="Sales manager" />
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 pt-1">
          <InitialsAvatar name={d.person.name} className="size-11" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{d.person.name}</p>
            <p className="text-sm text-muted-foreground">Seeka Sales Manager</p>
          </div>
          <StatusBadge status={d.progress.status} />
        </CardContent>
      </Card>

      <form onSubmit={save}>
        <Card className="gap-0 py-0">
          <CardHeader className="border-b py-3"><CardTitle className="text-sm">Target for the month</CardTitle></CardHeader>
          <CardContent className="space-y-5 p-4">
            <div className="grid gap-1.5">
              <Label htmlFor="tg-month">Month</Label>
              <Input
                id="tg-month" type="month" className="w-44" value={period}
                onChange={(e) => e.target.value && router.replace(`${pathname}?period=${e.target.value}`, { scroll: false })}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {METRIC_ORDER.map((k) => (
                <div key={k} className="grid gap-1.5">
                  <Label htmlFor={`tg-${k}`}>{METRIC_LABELS[k]}</Label>
                  <Input
                    id={`tg-${k}`} type="number" inputMode={k === "bookingValue" ? "decimal" : "numeric"} min={0} step={k === "bookingValue" ? "any" : 1}
                    placeholder="No goal" value={form[k]} disabled={!d.canEdit}
                    aria-invalid={invalid === k || undefined}
                    onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))}
                  />
                  <p className="text-xs text-muted-foreground">
                    {HINT[k]} · so far {fmtMetric(k, d.progress.actual[k])}
                  </p>
                  {invalid === k && <p className="text-xs text-destructive">{k === "bookingValue" ? "Enter an amount of 0 or more." : "Enter a whole number of 0 or more."}</p>}
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Leave a field blank for no goal on it. Clearing every field removes the month&apos;s target.
              {d.progress.setBy ? ` Last set by ${d.progress.setBy}.` : ""}
            </p>
          </CardContent>
          <div className="flex flex-wrap justify-end gap-2 border-t p-3">
            <Button asChild variant="ghost"><Link href={back}>Cancel</Link></Button>
            {d.canEdit
              ? <Button type="submit" disabled={saving || !!invalid}>{saving ? "Saving…" : empty && d.progress.target ? "Clear target" : "Save target"}</Button>
              : <span className="self-center text-xs text-muted-foreground">Only the Seeka central team can change this target.</span>}
          </div>
        </Card>
      </form>
    </div>
  );
}
