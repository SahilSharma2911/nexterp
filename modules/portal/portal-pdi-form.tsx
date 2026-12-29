"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, X, Minus, Plus, Trash2, Camera, AlertTriangle } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MultiImageUpload } from "@/components/multi-image-upload";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { cn } from "@/lib/utils";
import {
  PDI_DEFECT_SEVERITIES,
  type PdiItemStatusV2,
  type PdiDefectSeverity,
} from "@/modules/dms/vehicles/lifecycle-schema";

// Admin-managed checklist template passed in from the server.
export type PdiChecklistGroup = { category: string; items: { label: string }[] };

// A saved, in-progress inspection the dealer can resume (structurally matches
// the server's PortalPdiDraft).
export type PdiDraft = {
  inspector: string;
  odometer: string;
  remarks: string;
  items: { category: string; label: string; status: PdiItemStatusV2; note: string }[];
  photos: string[];
  defects: { title: string; description: string; severity: string }[];
};

type Item = { category: string; label: string; status: PdiItemStatusV2; note: string };
type Defect = { title: string; description: string; severity: PdiDefectSeverity };

const STATUS_OPT: { value: PdiItemStatusV2; icon: typeof Check; cls: string }[] = [
  { value: "PASS", icon: Check, cls: "data-[on=true]:bg-emerald-500 data-[on=true]:text-white data-[on=true]:border-emerald-500" },
  { value: "FAIL", icon: X, cls: "data-[on=true]:bg-red-500 data-[on=true]:text-white data-[on=true]:border-red-500" },
  { value: "NA", icon: Minus, cls: "data-[on=true]:bg-muted-foreground data-[on=true]:text-white data-[on=true]:border-muted-foreground" },
];

const SEVERITY_TONE: Record<PdiDefectSeverity, string> = {
  LOW: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  MEDIUM: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  HIGH: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
  CRITICAL: "bg-red-500/15 text-red-600 dark:text-red-400",
};

function freshItems(checklist: PdiChecklistGroup[]): Item[] {
  return checklist.flatMap((g) =>
    g.items.map((it) => ({
      category: g.category,
      label: it.label,
      status: "PASS" as PdiItemStatusV2,
      note: "",
    })),
  );
}

// Full-page Pre-Delivery Inspection form for the dealer portal. Entered from the
// vehicle's PDI tab via the Run/Resume PDI button; Save keeps a draft, Submit
// finalises (and signs off) then returns to the vehicle page.
export function PortalPdiForm({
  vehicleId,
  checklist,
  draft,
  backHref,
}: {
  vehicleId: string;
  checklist: PdiChecklistGroup[];
  draft?: PdiDraft | null;
  backHref: string;
}) {
  const router = useRouter();
  const categories = useMemo(() => checklist.map((g) => g.category), [checklist]);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [cat, setCat] = useState<string>(categories[0] ?? "");
  const [inspector, setInspector] = useState(draft?.inspector ?? "");
  const [odometer, setOdometer] = useState(draft?.odometer ?? "");
  const [remarks, setRemarks] = useState(draft?.remarks ?? "");
  const [items, setItems] = useState<Item[]>(() =>
    draft ? draft.items.map((i) => ({ ...i, note: i.note ?? "" })) : freshItems(checklist),
  );
  const [photos, setPhotos] = useState<string[]>(draft?.photos ?? []);
  const [defects, setDefects] = useState<Defect[]>(() =>
    draft
      ? draft.defects.map((d) => ({
          title: d.title,
          description: d.description,
          severity: d.severity as PdiDefectSeverity,
        }))
      : [],
  );

  const total = items.length;
  const passed = items.filter((i) => i.status === "PASS").length;
  const failed = items.filter((i) => i.status === "FAIL").length;
  const na = items.filter((i) => i.status === "NA").length;
  const progress = total ? Math.round(((passed + failed + na) / total) * 100) : 0;

  const perCategoryFail = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of items)
      if (i.status === "FAIL") m.set(i.category, (m.get(i.category) ?? 0) + 1);
    return m;
  }, [items]);

  function setStatus(label: string, category: string, status: PdiItemStatusV2) {
    setItems((arr) =>
      arr.map((x) => (x.label === label && x.category === category ? { ...x, status } : x)),
    );
  }

  function payload() {
    return {
      inspector: inspector || undefined,
      odometer: odometer ? Number(odometer) : undefined,
      remarks: remarks || undefined,
      items: items.map((i) => ({
        category: i.category,
        label: i.label,
        status: i.status,
        note: i.note || undefined,
      })),
      photos,
      defects: defects
        .filter((d) => d.title.trim())
        .map((d) => ({
          title: d.title,
          description: d.description || undefined,
          severity: d.severity,
        })),
    };
  }

  // Save progress without finalising — the dealer can leave and resume later.
  async function save() {
    setSaving(true);
    try {
      await api.put(`/portal/vehicles/${vehicleId}/pdi`, payload());
      toast.success("Progress saved — you can finish this PDI later");
      router.refresh();
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
          "Could not save your progress",
      );
    } finally {
      setSaving(false);
    }
  }

  async function submit() {
    setBusy(true);
    try {
      const res = await api.post<{ result: "PASS" | "FAIL" }>(
        `/portal/vehicles/${vehicleId}/pdi`,
        payload(),
      );
      if (res.data.result === "PASS") {
        toast.success("PDI passed — vehicle ready for delivery");
      } else {
        toast.warning("PDI recorded as failed — fix the flagged items and re-inspect");
      }
      router.push(backHref);
      router.refresh();
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
          "Could not submit the PDI",
      );
      setBusy(false);
    }
  }

  const catItems = items.filter((i) => i.category === cat);

  return (
    <div className="space-y-5">
      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg border p-2.5">
          <p className="text-[11px] text-muted-foreground">Progress</p>
          <p className="text-lg font-bold tabular-nums">{progress}%</p>
        </div>
        <div className="rounded-lg border p-2.5">
          <p className="text-[11px] text-muted-foreground">Checklist</p>
          <p className="text-lg font-bold tabular-nums">
            {passed + na}/{total}
          </p>
        </div>
        <div className="rounded-lg border p-2.5">
          <p className="text-[11px] text-muted-foreground">Punch items</p>
          <p className={cn("text-lg font-bold tabular-nums", defects.length > 0 && "text-amber-600")}>
            {defects.length}
          </p>
        </div>
        <div className="rounded-lg border p-2.5">
          <p className="text-[11px] text-muted-foreground">Failures</p>
          <p className={cn("text-lg font-bold tabular-nums", failed > 0 && "text-red-600")}>
            {failed}
          </p>
        </div>
      </div>

      {/* Inspector + odometer */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-xs">Inspector</Label>
          <Input value={inspector} onChange={(e) => setInspector(e.target.value)} placeholder="Name" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Odometer (km)</Label>
          <Input
            type="number"
            min="0"
            value={odometer}
            onChange={(e) => setOdometer(e.target.value)}
            placeholder="Optional"
          />
        </div>
      </div>

      {/* Checklist + side column — fills the page width on large screens. */}
      <div className="grid gap-5 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <Label className="mb-1.5 block text-xs font-medium">Checklist</Label>
        <Tabs value={cat} onValueChange={(v) => setCat(v)}>
          <TabsList className="flex-wrap">
            {categories.map((c) => {
              const f = perCategoryFail.get(c) ?? 0;
              return (
                <TabsTrigger key={c} value={c}>
                  {c}
                  {f > 0 && (
                    <span className="ml-1 rounded-full bg-red-500 px-1.5 text-[10px] text-white">
                      {f}
                    </span>
                  )}
                </TabsTrigger>
              );
            })}
          </TabsList>
          <TabsContent value={cat} className="mt-3">
            <ul className="divide-y rounded-lg border">
              {catItems.map((it) => (
                <li key={it.label} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="min-w-0 flex-1 text-sm">{it.label}</span>
                  <div className="flex shrink-0 items-center gap-1">
                    {STATUS_OPT.map((o) => {
                      const Icon = o.icon;
                      return (
                        <button
                          key={o.value}
                          type="button"
                          data-on={it.status === o.value}
                          title={o.value === "NA" ? "N/A" : o.value}
                          onClick={() => setStatus(it.label, it.category, o.value)}
                          className={cn(
                            "inline-flex size-7 items-center justify-center rounded-md border bg-background text-muted-foreground transition-colors hover:bg-muted",
                            o.cls,
                          )}
                        >
                          <Icon className="size-4" />
                        </button>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ul>
          </TabsContent>
        </Tabs>
      </div>

      <div className="space-y-5">
      {/* Punch list */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label className="flex items-center gap-1.5 text-xs font-medium">
            <AlertTriangle className="size-3.5" /> Punch list (corrections)
          </Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setDefects((d) => [...d, { title: "", description: "", severity: "MEDIUM" }])}
          >
            <Plus className="size-4" /> Add item
          </Button>
        </div>
        {defects.length === 0 ? (
          <p className="rounded-lg border border-dashed px-3 py-3 text-center text-xs text-muted-foreground">
            No punch items. Add one for any defect that needs correction.
          </p>
        ) : (
          <div className="space-y-2">
            {defects.map((d, i) => (
              <div key={i} className="space-y-2 rounded-lg border p-2.5">
                <div className="flex items-center gap-2">
                  <Input
                    className="flex-1"
                    placeholder="Issue (e.g. Left door alignment)"
                    value={d.title}
                    onChange={(e) =>
                      setDefects((a) => a.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))
                    }
                  />
                  <Select
                    value={d.severity}
                    onValueChange={(v) =>
                      setDefects((a) => a.map((x, j) => (j === i ? { ...x, severity: v as PdiDefectSeverity } : x)))
                    }
                  >
                    <SelectTrigger className="w-28">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PDI_DEFECT_SEVERITIES.map((s) => (
                        <SelectItem key={s} value={s}>
                          <Badge variant="secondary" className={SEVERITY_TONE[s]}>{s}</Badge>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0"
                    onClick={() => setDefects((a) => a.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                <Input
                  placeholder="Details (optional)"
                  value={d.description}
                  onChange={(e) =>
                    setDefects((a) => a.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))
                  }
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Photos */}
      <div className="space-y-1.5">
        <Label className="flex items-center gap-1.5 text-xs font-medium">
          <Camera className="size-3.5" /> Photo documentation
        </Label>
        <MultiImageUpload value={photos} onChange={setPhotos} max={12} />
      </div>

      {/* Remarks */}
      <div className="space-y-1.5">
        <Label className="text-xs">Remarks (optional)</Label>
        <Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
      </div>
      </div>
      </div>

      {/* Sticky action bar */}
      <div className="sticky bottom-0 -mx-1 flex items-center justify-between gap-2 border-t bg-background/95 px-1 py-3 backdrop-blur">
        <Button variant="ghost" onClick={() => router.push(backHref)}>
          Back
        </Button>
        <div className="flex gap-2">
          <Button variant="outline" disabled={saving || busy} onClick={save}>
            {saving ? "Saving…" : "Save progress"}
          </Button>
          <Button disabled={busy || saving} onClick={() => setConfirmSubmit(true)}>
            {busy ? "Submitting…" : failed > 0 ? "Submit (with failures)" : "Submit PDI"}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmSubmit}
        onOpenChange={setConfirmSubmit}
        title={<>Submit &amp; sign off this PDI?</>}
        description={
          failed > 0 ? (
            <>
              {failed} item{failed > 1 ? "s" : ""} failed, so this records a{" "}
              <strong>failed</strong> inspection — the vehicle stays at your showroom for
              re-work. You&apos;ll sign off as the inspector. This can&apos;t be undone.
            </>
          ) : (
            <>
              This records your sign-off as the inspector and marks the vehicle{" "}
              <strong>PDI passed</strong> — ready for delivery. This can&apos;t be undone.
            </>
          )
        }
        confirmLabel={failed > 0 ? "Submit as failed" : "Submit & sign off"}
        onConfirm={submit}
      />
    </div>
  );
}
