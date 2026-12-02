"use client";

import { useState } from "react";
import { Plus, Trash2, TriangleAlert } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCanWrite } from "@/components/session-context";
import { cn } from "@/lib/utils";
import {
  DEFECT_SEVERITIES,
  DEFECT_SEVERITY_LABELS,
  DEFECT_STATUSES,
  DEFECT_STATUS_LABELS,
  type DefectSeverity,
  type PdiDefectRow,
} from "./schema";
import {
  useAddPdiDefect,
  useRemovePdiDefect,
  useUpdatePdiDefect,
} from "./queries";

const severityStyle: Record<DefectSeverity, string> = {
  LOW: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
  MEDIUM: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  HIGH: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
  CRITICAL: "bg-red-500/15 text-red-600 dark:text-red-400",
};

export function PdiDefects({
  pdiId,
  defects,
  readOnly,
}: {
  pdiId: string;
  defects: PdiDefectRow[];
  readOnly?: boolean;
}) {
  const canWrite = useCanWrite("dms") && !readOnly;
  const add = useAddPdiDefect(pdiId);
  const update = useUpdatePdiDefect(pdiId);
  const remove = useRemovePdiDefect(pdiId);

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState<DefectSeverity>("MEDIUM");
  const [assignee, setAssignee] = useState("");

  async function submit() {
    if (!title.trim()) return;
    await add.mutateAsync({
      title,
      description: description || null,
      severity,
      assignee: assignee || null,
    });
    setTitle("");
    setDescription("");
    setSeverity("MEDIUM");
    setAssignee("");
    setOpen(false);
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm">
          <TriangleAlert className="size-4 text-muted-foreground" />
          Punch List ({defects.length})
        </CardTitle>
        {canWrite && (
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
            <Plus className="size-4" />
            Add defect
          </Button>
        )}
      </CardHeader>
      <CardContent className="p-0">
        {defects.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">
            No defects logged — vehicle is clean.
          </p>
        ) : (
          <ul className="divide-y">
            {defects.map((d) => (
              <li key={d.id} className="flex items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{d.title}</span>
                    <span
                      className={cn(
                        "inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium uppercase",
                        severityStyle[d.severity],
                      )}
                    >
                      {DEFECT_SEVERITY_LABELS[d.severity]}
                    </span>
                  </div>
                  {d.description && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {d.description}
                    </p>
                  )}
                  {d.assignee && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Assigned to {d.assignee}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Select
                    value={d.status}
                    disabled={!canWrite}
                    onValueChange={(v) =>
                      update.mutate({
                        defectId: d.id,
                        values: { status: v as PdiDefectRow["status"] },
                      })
                    }
                  >
                    <SelectTrigger className="h-7 w-[130px] text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DEFECT_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {DEFECT_STATUS_LABELS[s]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {canWrite && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7 text-muted-foreground hover:text-destructive"
                      onClick={() => remove.mutate(d.id)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log a defect</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What's wrong? (e.g. Scratch on left panel)"
            />
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Details (optional)"
              rows={3}
            />
            <div className="grid grid-cols-2 gap-3">
              <Select
                value={severity}
                onValueChange={(v) => setSeverity(v as DefectSeverity)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DEFECT_SEVERITIES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {DEFECT_SEVERITY_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                placeholder="Assignee (optional)"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={add.isPending || !title.trim()}>
              {add.isPending ? "Saving…" : "Add defect"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
