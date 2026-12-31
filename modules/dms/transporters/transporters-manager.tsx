"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef, TableMeta } from "@tanstack/react-table";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Loader2 } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/data-table/data-table";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import type { Transporter, TransporterValues } from "./schema";

type Meta = TableMeta<Transporter> & {
  onEdit: (t: Transporter) => void;
  onDelete: (t: Transporter) => void;
};

const dash = <span className="text-muted-foreground">—</span>;

const columns: ColumnDef<Transporter>[] = [
  {
    accessorKey: "name",
    header: "Transporter",
    cell: ({ row }) => (
      <div className="flex items-center gap-2">
        <Link
          href={`/dms/transporters/${row.original.id}`}
          className="font-medium text-primary hover:underline"
        >
          {row.original.name}
        </Link>
        {!row.original.active && <Badge variant="outline">Inactive</Badge>}
      </div>
    ),
  },
  {
    accessorKey: "vehicleNo",
    header: "Vehicle / truck",
    cell: ({ row }) =>
      row.original.vehicleNo ? (
        <span className="font-mono text-xs">{row.original.vehicleNo}</span>
      ) : (
        dash
      ),
  },
  {
    id: "contact",
    header: "Contact",
    cell: ({ row }) => {
      const { contactPerson, phone } = row.original;
      if (!contactPerson && !phone) return dash;
      return (
        <div className="text-sm">
          {contactPerson && <span>{contactPerson}</span>}
          {phone && <span className="ml-1 text-muted-foreground">· {phone}</span>}
        </div>
      );
    },
  },
  {
    accessorKey: "gstin",
    header: "GSTIN",
    cell: ({ row }) =>
      row.original.gstin ? (
        <span className="font-mono text-xs">{row.original.gstin}</span>
      ) : (
        dash
      ),
  },
  {
    id: "actions",
    cell: ({ row, table }) => {
      const m = table.options.meta as Meta;
      return (
        <div className="flex justify-end gap-1.5">
          <Button size="sm" variant="outline" onClick={() => m.onEdit(row.original)}>
            <Pencil className="size-4" /> Edit
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => m.onDelete(row.original)}
            aria-label="Delete"
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      );
    },
  },
];

const BLANK: TransporterValues = {
  name: "",
  vehicleNo: "",
  contactPerson: "",
  phone: "",
  gstin: "",
  notes: "",
  active: true,
};

export function TransportersManager() {
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({
    queryKey: ["transporters"],
    queryFn: async () => (await api.get<Transporter[]>("/transporters")).data,
  });

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [del, setDel] = useState<Transporter | null>(null);
  const [f, setF] = useState<TransporterValues>(BLANK);
  const set =
    (k: keyof TransporterValues) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setF((s) => ({ ...s, [k]: e.target.value }));

  const openCreate = () => {
    setEditingId(null);
    setF(BLANK);
    setOpen(true);
  };
  const openEdit = (t: Transporter) => {
    setEditingId(t.id);
    setF({
      name: t.name,
      vehicleNo: t.vehicleNo ?? "",
      contactPerson: t.contactPerson ?? "",
      phone: t.phone ?? "",
      gstin: t.gstin ?? "",
      notes: t.notes ?? "",
      active: t.active,
    });
    setOpen(true);
  };

  const save = useMutation({
    mutationFn: async () => {
      const body = { ...f, name: (f.name ?? "").trim() };
      if (editingId) return (await api.patch(`/transporters/${editingId}`, body)).data;
      return (await api.post("/transporters", body)).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["transporters"] });
      qc.invalidateQueries({ queryKey: ["transporter-options"] });
      toast.success(editingId ? "Transporter updated" : "Transporter added");
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message || "Could not save"),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => api.delete(`/transporters/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["transporters"] });
      qc.invalidateQueries({ queryKey: ["transporter-options"] });
      toast.success("Transporter deleted");
      setDel(null);
    },
    onError: (e: Error) => toast.error(e.message || "Could not delete"),
  });

  const meta: Meta = { onEdit: openEdit, onDelete: setDel };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={openCreate}>
          <Plus className="size-4" /> Add transporter
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={data}
        loading={isLoading && !data.length}
        meta={meta}
        emptyMessage="No transporters yet. Add one so the dispatch team can pick it instead of retyping."
      />

      {/* Add / edit dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit transporter" : "Add transporter"}</DialogTitle>
            <DialogDescription>
              Saved carriers appear in the dispatch picker and prefill the transporter &amp;
              truck number.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs">Transporter name</Label>
              <Input value={f.name} onChange={set("name")} placeholder="e.g. VRL Logistics" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Vehicle / truck no.</Label>
                <Input value={f.vehicleNo ?? ""} onChange={set("vehicleNo")} placeholder="e.g. GJ01AB1234" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">GSTIN</Label>
                <Input value={f.gstin ?? ""} onChange={set("gstin")} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Contact person</Label>
                <Input value={f.contactPerson ?? ""} onChange={set("contactPerson")} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Phone</Label>
                <Input value={f.phone ?? ""} onChange={set("phone")} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Notes</Label>
              <Input value={f.notes ?? ""} onChange={set("notes")} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={f.active ?? true}
                onCheckedChange={(v) => setF((s) => ({ ...s, active: v === true }))}
              />
              Active (shown in the dispatch picker)
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              {save.isPending && <Loader2 className="size-4 animate-spin" />}
              {editingId ? "Save changes" : "Add transporter"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title={<>Delete {del?.name}?</>}
        description="This removes the transporter from the dispatch picker. Past dispatches keep the name already recorded on them."
        onConfirm={async () => {
          if (del) await remove.mutateAsync(del.id);
        }}
      />
    </div>
  );
}
