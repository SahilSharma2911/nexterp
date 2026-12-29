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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MultiImageUpload } from "@/components/multi-image-upload";
import { cn } from "@/lib/utils";
import {
  PDI_CATEGORIES,
  PDI_CHECKLIST_V2,
  PDI_DEFECT_SEVERITIES,
  type PdiCategory,
  type PdiItemStatusV2,
  type PdiDefectSeverity,
} from "@/modules/dms/vehicles/lifecycle-schema";

type Item = { category: PdiCategory; label: string; status: PdiItemStatusV2; note: string };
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

function freshItems(): Item[] {
  return PDI_CATEGORIES.flatMap((category) =>
    PDI_CHECKLIST_V2[category].map((label) => ({
      category,
      label,
      status: "PASS" as PdiItemStatusV2,
      note: "",
    })),
  );
}

export function PortalPdiDialog({
  vehicleId,
  open,
  onClose,
}: {
  vehicleId: string;
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [cat, setCat] = useState<PdiCategory>("Exterior");
  const [inspector, setInspector] = useState("");
  const [odometer, setOdometer] = useState("");
  const [remarks, setRemarks] = useState("");
  const [items, setItems] = useState<Item[]>(freshItems);
  const [photos, setPhotos] = useState<string[]>([]);
  const [defects, setDefects] = useState<Defect[]>([]);

  // KPIs for the header strip.
  const total = items.length;
  const passed = items.filter((i) => i.status === "PASS").length;
  const failed = items.filter((i) => i.status === "FAIL").length;
  const na = items.filter((i) => i.status === "NA").length;
  const progress = total ? Math.round(((passed + failed + na) / total) * 100) : 0;

  const perCategoryFail = useMemo(() => {
    const m = new Map<PdiCategory, number>();
    for (const i of items)
      if (i.status === "FAIL") m.set(i.category, (m.get(i.category) ?? 0) + 1);
    return m;
  }, [items]);

  function setStatus(label: string, category: PdiCategory, status: PdiItemStatusV2) {
    setItems((arr) =>
      arr.map((x) => (x.label === label && x.category === category ? { ...x, status } : x)),
    );
  }

  function reset() {
    setCat("Exterior");
    setInspector("");
    setOdometer("");
    setRemarks("");
    setItems(freshItems());
    setPhotos([]);
    setDefects([]);
  }

  async function submit() {
    setBusy(true);
    try {
      const res = await api.post<{ result: "PASS" | "FAIL" }>(
        `/portal/vehicles/${vehicleId}/pdi`,
        {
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
        },
      );
      if (res.data.result === "PASS") {
        toast.success("PDI passed — vehicle ready for delivery");
        onClose();
        reset();
        router.refresh();
      } else {
        toast.warning("PDI recorded as failed — fix the flagged items and re-inspect");
        router.refresh();
      }
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
          "Could not submit the PDI",
      );
    } finally {
      setBusy(false);
    }
  }

  const catItems = items.filter((i) => i.category === cat);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Pre-Delivery Inspection</DialogTitle>
          <DialogDescription>
            Work through each area, flag any issue as a punch item, and add photos.
            All items must pass to mark the vehicle ready.
          </DialogDescription>
        </DialogHeader>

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

        {/* Checklist by category */}
        <div>
          <Label className="mb-1.5 block text-xs font-medium">Checklist</Label>
          <Tabs value={cat} onValueChange={(v) => setCat(v as PdiCategory)}>
            <TabsList className="flex-wrap">
              {PDI_CATEGORIES.map((c) => {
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

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={busy} onClick={submit}>
            {busy ? "Submitting…" : failed > 0 ? "Submit (with failures)" : "Submit PDI"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
