"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

type Props = {
  itemId: string;
  itemCode: string;
  itemName: string;
  salesRate: number;
  modelNo: string | null;
  taxCode: string | null;
};

// Inline quick-edit of a finished good's basics (name / price / model / HSN)
// right from its detail page — no need to open the full item form.
export function FinishedGoodQuickEdit(p: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState({
    itemName: p.itemName,
    salesRate: String(p.salesRate ?? ""),
    modelNo: p.modelNo ?? "",
    taxCode: p.taxCode ?? "",
  });

  const reset = () =>
    setF({
      itemName: p.itemName,
      salesRate: String(p.salesRate ?? ""),
      modelNo: p.modelNo ?? "",
      taxCode: p.taxCode ?? "",
    });

  async function save() {
    if (!f.itemName.trim()) {
      toast.error("Item name is required");
      return;
    }
    setSaving(true);
    try {
      await api.patch(`/items/${p.itemId}/basics`, {
        itemName: f.itemName.trim(),
        salesRate: f.salesRate === "" ? null : Number(f.salesRate),
        modelNo: f.modelNo.trim() || null,
        taxCode: f.taxCode.trim() || null,
      });
      toast.success("Finished good updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      const msg =
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        "Could not save";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) reset();
        setOpen(o);
      }}
    >
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Pencil className="size-4" /> Edit details
      </Button>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit finished good</DialogTitle>
          <DialogDescription>
            {p.itemCode} — update the basics. Full specs &amp; BoM are edited from the
            item master.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <div className="space-y-1.5">
            <Label className="text-xs">Name</Label>
            <Input
              value={f.itemName}
              onChange={(e) => setF((s) => ({ ...s, itemName: e.target.value }))}
              placeholder="e.g. E-Scooter City"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Selling price (₹)</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={f.salesRate}
                onChange={(e) => setF((s) => ({ ...s, salesRate: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Model number</Label>
              <Input
                value={f.modelNo}
                onChange={(e) => setF((s) => ({ ...s, modelNo: e.target.value }))}
                placeholder="e.g. HM-1200"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">HSN / tax code</Label>
            <Input
              value={f.taxCode}
              onChange={(e) => setF((s) => ({ ...s, taxCode: e.target.value }))}
              placeholder="e.g. 8711"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
