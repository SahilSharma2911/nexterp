"use client";

import { useEffect, useState } from "react";
import { Plus, Send } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtMoney, fmtDateTime } from "@/lib/format";
import { useSupplierOptions } from "@/features/suppliers/queries";
import {
  OEM_CLAIM_STATUSES,
  OEM_STATUS_LABELS,
  type OemClaimRow,
  type OemClaimStatus,
} from "./schema";

function err(e: unknown) {
  return (
    (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
    "Something went wrong"
  );
}

export function ClaimOemPanel({ claimId }: { claimId: string }) {
  const { data: suppliers = [] } = useSupplierOptions();
  const [rows, setRows] = useState<OemClaimRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [supplierId, setSupplierId] = useState("");

  useEffect(() => {
    api
      .get<OemClaimRow[]>(`/warranty-claims/${claimId}/oem-claims`)
      .then(({ data }) => setRows(data))
      .finally(() => setLoading(false));
  }, [claimId]);

  async function create() {
    if (!supplierId) return;
    try {
      const { data } = await api.post<OemClaimRow[]>(
        `/warranty-claims/${claimId}/oem-claims`,
        { supplierId },
      );
      setRows(data);
      setSupplierId("");
      toast.success("OEM claim created");
    } catch (e) {
      toast.error(err(e));
    }
  }

  function replace(row: OemClaimRow) {
    setRows((rs) => rs.map((r) => (r.id === row.id ? row : r)));
  }

  if (loading) return <Skeleton className="h-32 w-full" />;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-sm">OEM submission &amp; tracking</CardTitle>
        <div className="flex items-center gap-2">
          <Combobox
            options={suppliers.map((s) => ({ value: s.id, label: s.supplierName }))}
            value={supplierId}
            onChange={setSupplierId}
            placeholder="OEM / supplier…"
            searchPlaceholder="Search suppliers…"
          />
          <Button size="sm" onClick={create} disabled={!supplierId}>
            <Plus className="size-4" /> Submit to OEM
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No OEM claims yet. Internal approval and OEM approval are separate —
            submit here to the responsible OEM.
          </p>
        ) : (
          rows.map((r) => <OemClaimCard key={r.id} row={r} onChange={replace} />)
        )}
      </CardContent>
    </Card>
  );
}

function OemClaimCard({
  row,
  onChange,
}: {
  row: OemClaimRow;
  onChange: (r: OemClaimRow) => void;
}) {
  const [approved, setApproved] = useState(String(row.approvedValue));
  const [rejected, setRejected] = useState(String(row.rejectedValue));
  const [reimbursed, setReimbursed] = useState(String(row.reimbursedValue));
  const [oemNo, setOemNo] = useState(row.oemClaimNo ?? "");
  const [comment, setComment] = useState("");

  async function patch(body: Record<string, unknown>) {
    try {
      const { data } = await api.patch<OemClaimRow>(`/oem-claims/${row.id}`, body);
      onChange(data);
      toast.success("OEM claim updated");
    } catch (e) {
      toast.error(err(e));
    }
  }

  async function addComment() {
    if (!comment.trim()) return;
    try {
      const { data } = await api.post<OemClaimRow>(`/oem-claims/${row.id}/comments`, {
        body: comment,
      });
      onChange(data);
      setComment("");
    } catch (e) {
      toast.error(err(e));
    }
  }

  return (
    <div className="rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-medium">{row.name}</span>
          <span className="text-sm text-muted-foreground">{row.supplier}</span>
        </div>
        <Select value={row.status} onValueChange={(v) => patch({ status: v as OemClaimStatus })}>
          <SelectTrigger className="w-52">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {OEM_CLAIM_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {OEM_STATUS_LABELS[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <span className="text-muted-foreground">
          Submitted <span className="block font-bold text-foreground">{fmtMoney(row.submittedValue)}</span>
        </span>
        <span className="text-muted-foreground">
          Approved <span className="block font-bold text-foreground">{fmtMoney(row.approvedValue)}</span>
        </span>
        <span className="text-muted-foreground">
          Reimbursed <span className="block font-bold text-foreground">{fmtMoney(row.reimbursedValue)}</span>
        </span>
        <span className="text-muted-foreground">
          Outstanding <span className="block font-bold text-amber-600">{fmtMoney(row.outstanding)}</span>
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-xs text-muted-foreground">
          OEM claim no.
          <Input className="mt-1 w-40" value={oemNo} onChange={(e) => setOemNo(e.target.value)} />
        </label>
        <label className="text-xs text-muted-foreground">
          Approved
          <Input className="mt-1 w-28" type="number" value={approved} onChange={(e) => setApproved(e.target.value)} />
        </label>
        <label className="text-xs text-muted-foreground">
          Rejected
          <Input className="mt-1 w-28" type="number" value={rejected} onChange={(e) => setRejected(e.target.value)} />
        </label>
        <label className="text-xs text-muted-foreground">
          Reimbursed
          <Input className="mt-1 w-28" type="number" value={reimbursed} onChange={(e) => setReimbursed(e.target.value)} />
        </label>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            patch({
              oemClaimNo: oemNo || null,
              approvedValue: Number(approved) || 0,
              rejectedValue: Number(rejected) || 0,
              reimbursedValue: Number(reimbursed) || 0,
            })
          }
        >
          Save
        </Button>
      </div>

      {/* Communication thread */}
      <div className="mt-3 border-t pt-3">
        {row.comms.length > 0 && (
          <ul className="mb-2 space-y-1.5 text-sm">
            {row.comms.map((c) => (
              <li key={c.id} className="flex items-start justify-between gap-2">
                <span>
                  <span className="font-medium">{c.author ?? "Note"}:</span> {c.body}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{fmtDateTime(c.at)}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <Input
            placeholder="Add a reviewer comment…"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <Button size="sm" variant="outline" onClick={addComment} disabled={!comment.trim()}>
            <Send className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
