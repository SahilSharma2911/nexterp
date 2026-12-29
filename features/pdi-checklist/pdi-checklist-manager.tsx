"use client";

import { useMemo, useState } from "react";
import { Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { cn } from "@/lib/utils";
import {
  useCreatePdiChecklistItem,
  useDeletePdiChecklistItem,
  usePdiChecklist,
  useUpdatePdiChecklistItem,
} from "./queries";
import type { PdiChecklistRow } from "./schema";

// Inline-editable item label — commits on blur / Enter when it actually changed.
function ItemRow({ item }: { item: PdiChecklistRow }) {
  const update = useUpdatePdiChecklistItem();
  const del = useDeletePdiChecklistItem();
  const [label, setLabel] = useState(item.label);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const commit = () => {
    const next = label.trim();
    if (next && next !== item.label) update.mutate({ id: item.id, values: { label: next } });
    else setLabel(item.label);
  };

  return (
    <div className="flex items-center gap-2 py-1.5">
      <Input
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className={cn("h-8", !item.active && "text-muted-foreground line-through")}
      />
      <Button
        size="icon"
        variant="ghost"
        className="size-8 shrink-0"
        title={item.active ? "Active — hide it" : "Hidden — show it"}
        onClick={() => update.mutate({ id: item.id, values: { active: !item.active } })}
      >
        {item.active ? <Eye className="size-4" /> : <EyeOff className="size-4 text-muted-foreground" />}
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="size-8 shrink-0 text-destructive"
        title="Remove"
        onClick={() => setConfirmOpen(true)}
      >
        <Trash2 className="size-4" />
      </Button>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Remove checklist item?"
        description={`"${item.label}" will no longer appear on new inspections. Existing PDIs keep their copy.`}
        confirmLabel="Remove"
        onConfirm={async () => {
          await del.mutateAsync(item.id);
        }}
      />
    </div>
  );
}

function AddItem({ category }: { category: string }) {
  const create = useCreatePdiChecklistItem();
  const [label, setLabel] = useState("");
  const add = () => {
    const l = label.trim();
    if (!l) return;
    create.mutate({ category, label: l }, { onSuccess: () => setLabel("") });
  };
  return (
    <div className="flex items-center gap-2 pt-2">
      <Input
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && add()}
        placeholder="Add a check…"
        className="h-8"
      />
      <Button size="sm" variant="outline" disabled={!label.trim() || create.isPending} onClick={add}>
        <Plus className="size-4" /> Add
      </Button>
    </div>
  );
}

export function PdiChecklistManager() {
  const { data: rows = [], isLoading } = usePdiChecklist();
  const create = useCreatePdiChecklistItem();
  const [newCat, setNewCat] = useState("");
  const [newCatItem, setNewCatItem] = useState("");

  // Group into categories, preserving first-seen order.
  const groups = useMemo(() => {
    const out: { category: string; items: PdiChecklistRow[] }[] = [];
    for (const r of rows) {
      let g = out.find((x) => x.category === r.category);
      if (!g) {
        g = { category: r.category, items: [] };
        out.push(g);
      }
      g.items.push(r);
    }
    return out;
  }, [rows]);

  const addCategory = () => {
    const cat = newCat.trim();
    const label = newCatItem.trim();
    if (!cat || !label) return;
    create.mutate(
      { category: cat, label },
      {
        onSuccess: () => {
          setNewCat("");
          setNewCatItem("");
        },
      },
    );
  };

  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        These are the checks every Pre-Delivery Inspection runs — for Seeka staff and
        in the dealer portal. Edit a line, hide one you don&apos;t need, or add your own.
        Changes apply to <span className="font-medium text-foreground">new</span>{" "}
        inspections; PDIs already recorded keep their original list.
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        {groups.map((g) => (
          <Card key={g.category}>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between gap-2 text-sm">
                <span>{g.category}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {g.items.filter((i) => i.active).length}/{g.items.length} active
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="divide-y">
                {g.items.map((it) => (
                  <ItemRow key={it.id} item={it} />
                ))}
              </div>
              <AddItem category={g.category} />
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Add a new area</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-2">
          <div className="min-w-[160px] flex-1 space-y-1">
            <label className="text-xs text-muted-foreground">Area / category</label>
            <Input
              value={newCat}
              onChange={(e) => setNewCat(e.target.value)}
              placeholder="e.g. Road test"
              className="h-8"
            />
          </div>
          <div className="min-w-[160px] flex-1 space-y-1">
            <label className="text-xs text-muted-foreground">First check</label>
            <Input
              value={newCatItem}
              onChange={(e) => setNewCatItem(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addCategory()}
              placeholder="e.g. Acceleration & braking"
              className="h-8"
            />
          </div>
          <Button
            size="sm"
            disabled={!newCat.trim() || !newCatItem.trim() || create.isPending}
            onClick={addCategory}
          >
            <Plus className="size-4" /> Add area
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
