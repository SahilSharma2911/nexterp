"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { fmtMoney } from "@/lib/format";
import {
  CLAIM_DOC_STATUSES,
  DOC_STATUS_LABELS,
  DEFAULT_DOC_TYPES,
  CLAIM_BORNE_BY,
  BORNE_BY_LABELS,
  type ClaimDocStatus,
  type ClaimLinesData,
} from "./lines-schema";

type Part = { partName: string; qty: number; unitPrice: number; serialNo: string };
type Labour = { description: string; hours: number; rate: number };
type Doc = { docType: string; status: ClaimDocStatus; comments: string };

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function ClaimLineItems({ claimId }: { claimId: string }) {
  const [loading, setLoading] = useState(true);
  const [editable, setEditable] = useState(false);
  const [parts, setParts] = useState<Part[]>([]);
  const [labour, setLabour] = useState<Labour[]>([]);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [additional, setAdditional] = useState(0);
  const [borneBy, setBorneBy] = useState<string>("");
  const [savingLines, setSavingLines] = useState(false);
  const [savingDocs, setSavingDocs] = useState(false);

  useEffect(() => {
    api
      .get<ClaimLinesData>(`/warranty-claims/${claimId}/lines`)
      .then(({ data }) => {
        setEditable(data.editable);
        setAdditional(data.additionalCharges);
        setBorneBy(data.borneBy ?? "");
        setParts(
          data.parts.map((p) => ({
            partName: p.partName,
            qty: p.qty,
            unitPrice: p.unitPrice,
            serialNo: p.serialNo ?? "",
          })),
        );
        setLabour(
          data.labour.map((l) => ({ description: l.description, hours: l.hours, rate: l.rate })),
        );
        setDocs(
          data.docs.length
            ? data.docs.map((d) => ({ docType: d.docType, status: d.status, comments: d.comments ?? "" }))
            : DEFAULT_DOC_TYPES.map((t) => ({ docType: t, status: "REQUIRED" as ClaimDocStatus, comments: "" })),
        );
      })
      .finally(() => setLoading(false));
  }, [claimId]);

  const partsTotal = round2(parts.reduce((s, p) => s + p.qty * p.unitPrice, 0));
  const labourTotal = round2(labour.reduce((s, l) => s + l.hours * l.rate, 0));
  const grand = round2(partsTotal + labourTotal + (additional || 0));

  async function saveLines() {
    setSavingLines(true);
    try {
      await api.put(`/warranty-claims/${claimId}/lines`, {
        parts: parts.filter((p) => p.partName.trim()),
        labour: labour.filter((l) => l.description.trim()),
        additionalCharges: additional || 0,
      });
      toast.success("Parts & labour saved");
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
          "Save failed",
      );
    } finally {
      setSavingLines(false);
    }
  }

  async function saveDocs() {
    setSavingDocs(true);
    try {
      await api.put(`/warranty-claims/${claimId}/documents`, {
        docs: docs.filter((d) => d.docType.trim()),
      });
      toast.success("Document checklist saved");
    } catch {
      toast.error("Save failed");
    } finally {
      setSavingDocs(false);
    }
  }

  async function saveBorne(v: string) {
    setBorneBy(v);
    try {
      await api.patch(`/warranty-claims/${claimId}/borne`, { borneBy: v || null });
      toast.success("Cost responsibility set");
    } catch {
      toast.error("Save failed");
    }
  }

  if (loading) return <Skeleton className="h-40 w-full" />;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-sm">Parts &amp; labour</CardTitle>
          {editable && (
            <Button size="sm" onClick={saveLines} disabled={savingLines}>
              {savingLines ? "Saving…" : "Save"}
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Parts */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">Parts</p>
              {editable && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setParts([...parts, { partName: "", qty: 1, unitPrice: 0, serialNo: "" }])}
                >
                  <Plus className="size-4" /> Part
                </Button>
              )}
            </div>
            {parts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No parts.</p>
            ) : (
              parts.map((p, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <Input
                    className="min-w-40 flex-1"
                    placeholder="Part name"
                    value={p.partName}
                    disabled={!editable}
                    onChange={(e) => setParts(parts.map((x, j) => (j === i ? { ...x, partName: e.target.value } : x)))}
                  />
                  <Input
                    className="w-20"
                    type="number"
                    min="0"
                    value={p.qty}
                    disabled={!editable}
                    onChange={(e) => setParts(parts.map((x, j) => (j === i ? { ...x, qty: Number(e.target.value) || 0 } : x)))}
                  />
                  <Input
                    className="w-28"
                    type="number"
                    min="0"
                    value={p.unitPrice}
                    disabled={!editable}
                    onChange={(e) => setParts(parts.map((x, j) => (j === i ? { ...x, unitPrice: Number(e.target.value) || 0 } : x)))}
                  />
                  <span className="w-24 text-right text-sm tabular-nums">{fmtMoney(round2(p.qty * p.unitPrice))}</span>
                  {editable && (
                    <Button size="icon" variant="ghost" className="size-9" onClick={() => setParts(parts.filter((_, j) => j !== i))}>
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Labour */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">Labour</p>
              {editable && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setLabour([...labour, { description: "", hours: 1, rate: 0 }])}
                >
                  <Plus className="size-4" /> Labour
                </Button>
              )}
            </div>
            {labour.length === 0 ? (
              <p className="text-sm text-muted-foreground">No labour.</p>
            ) : (
              labour.map((l, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <Input
                    className="min-w-40 flex-1"
                    placeholder="Activity"
                    value={l.description}
                    disabled={!editable}
                    onChange={(e) => setLabour(labour.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))}
                  />
                  <Input
                    className="w-20"
                    type="number"
                    min="0"
                    value={l.hours}
                    disabled={!editable}
                    onChange={(e) => setLabour(labour.map((x, j) => (j === i ? { ...x, hours: Number(e.target.value) || 0 } : x)))}
                  />
                  <Input
                    className="w-28"
                    type="number"
                    min="0"
                    value={l.rate}
                    disabled={!editable}
                    onChange={(e) => setLabour(labour.map((x, j) => (j === i ? { ...x, rate: Number(e.target.value) || 0 } : x)))}
                  />
                  <span className="w-24 text-right text-sm tabular-nums">{fmtMoney(round2(l.hours * l.rate))}</span>
                  {editable && (
                    <Button size="icon" variant="ghost" className="size-9" onClick={() => setLabour(labour.filter((_, j) => j !== i))}>
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Totals */}
          <div className="flex flex-wrap items-center justify-end gap-4 border-t pt-3 text-sm">
            <span className="text-muted-foreground">Parts {fmtMoney(partsTotal)}</span>
            <span className="text-muted-foreground">Labour {fmtMoney(labourTotal)}</span>
            <span className="flex items-center gap-2">
              <span className="text-muted-foreground">Additional</span>
              <Input
                className="w-28"
                type="number"
                min="0"
                value={additional}
                disabled={!editable}
                onChange={(e) => setAdditional(Number(e.target.value) || 0)}
              />
            </span>
            <span className="text-base font-bold">Total {fmtMoney(grand)}</span>
          </div>
          <div className="flex items-center justify-end gap-2 text-sm">
            <span className="text-muted-foreground">Cost borne by</span>
            <Select value={borneBy} onValueChange={saveBorne}>
              <SelectTrigger className="w-44">
                <SelectValue placeholder="Unassigned" />
              </SelectTrigger>
              <SelectContent>
                {CLAIM_BORNE_BY.map((b) => (
                  <SelectItem key={b} value={b}>
                    {BORNE_BY_LABELS[b]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Document checklist */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-sm">Document checklist</CardTitle>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setDocs([...docs, { docType: "", status: "REQUIRED", comments: "" }])}>
              <Plus className="size-4" /> Document
            </Button>
            <Button size="sm" onClick={saveDocs} disabled={savingDocs}>
              {savingDocs ? "Saving…" : "Save"}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {docs.map((d, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <Input
                className="min-w-40 flex-1"
                placeholder="Document type"
                value={d.docType}
                onChange={(e) => setDocs(docs.map((x, j) => (j === i ? { ...x, docType: e.target.value } : x)))}
              />
              <Select
                value={d.status}
                onValueChange={(v) => setDocs(docs.map((x, j) => (j === i ? { ...x, status: v as ClaimDocStatus } : x)))}
              >
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CLAIM_DOC_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {DOC_STATUS_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                className="min-w-40 flex-1"
                placeholder="Comments"
                value={d.comments}
                onChange={(e) => setDocs(docs.map((x, j) => (j === i ? { ...x, comments: e.target.value } : x)))}
              />
              <Button size="icon" variant="ghost" className="size-9" onClick={() => setDocs(docs.filter((_, j) => j !== i))}>
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
