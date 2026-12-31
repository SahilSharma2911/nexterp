"use client";

// Building blocks shared by the booking pipeline sections (booking page and
// Customer 360 → Booking): status badges, the view / edit card, form fields
// and the save-and-refresh hook.
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errMsg } from "@/modules/crm/use-crm-me";
import type { BookingFulfilment } from "./schema";

const GOOD = "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300";
const BAD = "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300";
const WAIT = "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300";
export const TONE: Record<string, string> = {
  VERIFIED: GOOD,
  APPROVED: GOOD,
  DISBURSED: GOOD,
  ISSUED: GOOD,
  REGISTERED: GOOD,
  REJECTED: BAD,
  SUBMITTED: WAIT,
  APPLIED: WAIT,
  UNDER_REVIEW: WAIT,
  PENDING: WAIT,
};
export const StatusBadge = ({ code, label }: { code: string; label: string }) => (
  <Badge variant="outline" className={TONE[code] ?? ""}>{label}</Badge>
);

export function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><p className="text-xs text-muted-foreground">{label}</p><p className="text-sm font-medium">{value ?? "—"}</p></div>;
}

export type Props = { d: BookingFulfilment; onChange: (d: BookingFulfilment) => void };

export function useSave(bookingId: string, onChange: Props["onChange"]) {
  const [saving, setSaving] = useState(false);
  async function save(body: Record<string, unknown>, ok: string) {
    setSaving(true);
    try {
      const { data } = await api.patch<BookingFulfilment>(`/crm/bookings/${bookingId}/pipeline`, body);
      onChange(data);
      toast.success(ok);
      return true;
    } catch (e) {
      toast.error(errMsg(e, "Couldn't save"));
      return false;
    } finally {
      setSaving(false);
    }
  }
  return { saving, save };
}

export function Section({
  title, badge, editable, editing, setEditing, view, form,
}: {
  title: string; badge?: React.ReactNode; editable: boolean; editing: boolean;
  setEditing: (v: boolean) => void; view: React.ReactNode; form: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm">{title}{badge}</CardTitle>
        {editable && !editing && <Button size="sm" variant="outline" onClick={() => setEditing(true)}>Update</Button>}
      </CardHeader>
      <CardContent>{editing ? form : view}</CardContent>
    </Card>
  );
}

export function Pick({ value, onChange, options, labels, id }: { value: string; onChange: (v: string) => void; options: readonly string[]; labels: Record<string, string>; id?: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>{options.map((o) => <SelectItem key={o} value={o}>{labels[o] ?? o}</SelectItem>)}</SelectContent>
    </Select>
  );
}

export function FormRow({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2">{children}</div>;
}
export function F({ label, children, htmlFor }: { label: string; children: React.ReactNode; htmlFor?: string }) {
  return <div className="space-y-1.5"><Label htmlFor={htmlFor} className="text-xs">{label}</Label>{children}</div>;
}
export function Actions({ saving, onCancel, onSave, label = "Save" }: { saving: boolean; onCancel: () => void; onSave: () => void; label?: string }) {
  return (
    <div className="mt-3 flex justify-end gap-2">
      <Button size="sm" variant="outline" onClick={onCancel}>Cancel</Button>
      <Button size="sm" disabled={saving} onClick={onSave}>{saving ? "Saving…" : label}</Button>
    </div>
  );
}
export const num = (s: string) => (s.trim() === "" ? null : Number(s));
