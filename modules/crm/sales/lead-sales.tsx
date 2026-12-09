"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { fmtMoney } from "@/lib/format";
import {
  QUOTATION_STATUSES, QT_STATUS_LABELS, BOOKING_STATUSES, BK_STATUS_LABELS,
  type LeadSales, type QuotationRow,
} from "./schema";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
function err(e: unknown) { return (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Failed"; }

export function LeadSalesPanel({ leadId, customerId, model }: { leadId: string; customerId: string; model: string }) {
  const [data, setData] = useState<LeadSales | null>(null);
  const [qModel, setQModel] = useState(model);
  const [base, setBase] = useState("");
  const [disc, setDisc] = useState("0");
  const [addl, setAddl] = useState("0");

  const load = () => api.get<LeadSales>(`/crm/leads/${leadId}/sales`).then(({ data }) => setData(data));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [leadId]);

  const total = round2((Number(base) || 0) - (Number(disc) || 0) + (Number(addl) || 0));

  async function createQuotation() {
    if (!qModel.trim() || !base) return;
    try {
      await api.post("/crm/quotations", { customerId, leadId, model: qModel, basePrice: Number(base) || 0, discount: Number(disc) || 0, additionalCharges: Number(addl) || 0 });
      setBase(""); setDisc("0"); setAddl("0"); toast.success("Quotation created"); load();
    } catch (e) { toast.error(err(e)); }
  }
  async function setQStatus(id: string, status: string) { try { await api.patch(`/crm/quotations/${id}`, { status }); load(); } catch (e) { toast.error(err(e)); } }
  async function book(q: QuotationRow) {
    try {
      await api.post("/crm/bookings", { customerId, leadId, model: q.model, variant: q.variant, amount: q.total });
      toast.success("Booking created"); load();
    } catch (e) { toast.error(err(e)); }
  }
  async function setBStatus(id: string, status: string) { try { await api.patch(`/crm/bookings/${id}`, { status }); load(); } catch (e) { toast.error(err(e)); } }

  if (!data) return null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="text-sm">Quotations</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <div className="flex flex-wrap items-end gap-2">
            <Input className="w-32" placeholder="Model" value={qModel} onChange={(e) => setQModel(e.target.value)} />
            <Input className="w-24" type="number" placeholder="Base" value={base} onChange={(e) => setBase(e.target.value)} />
            <Input className="w-20" type="number" placeholder="Disc" value={disc} onChange={(e) => setDisc(e.target.value)} />
            <Input className="w-20" type="number" placeholder="Add'l" value={addl} onChange={(e) => setAddl(e.target.value)} />
            <span className="text-sm font-bold tabular-nums">{fmtMoney(total)}</span>
            <Button size="icon" className="size-9" onClick={createQuotation}><Plus className="size-4" /></Button>
          </div>
          <ul className="divide-y text-sm">
            {data.quotations.map((q) => (
              <li key={q.id} className="flex items-center justify-between gap-2 py-1.5">
                <span><span className="font-mono text-xs">{q.name}</span> · {q.model} · <span className="font-medium">{fmtMoney(q.total)}</span></span>
                <span className="flex items-center gap-1.5">
                  <Select value={q.status} onValueChange={(v) => setQStatus(q.id, v)}>
                    <SelectTrigger className="h-7 w-32 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>{QUOTATION_STATUSES.map((s) => <SelectItem key={s} value={s}>{QT_STATUS_LABELS[s]}</SelectItem>)}</SelectContent>
                  </Select>
                  <Button size="sm" variant="outline" onClick={() => book(q)}>Book</Button>
                </span>
              </li>
            ))}
            {data.quotations.length === 0 && <li className="py-2 text-muted-foreground">No quotations.</li>}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm">Bookings</CardTitle></CardHeader>
        <CardContent>
          <ul className="divide-y text-sm">
            {data.bookings.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2 py-1.5">
                <span><span className="font-mono text-xs">{b.name}</span> · {b.model} · <span className="font-medium">{fmtMoney(b.amount)}</span></span>
                <Select value={b.status} onValueChange={(v) => setBStatus(b.id, v)}>
                  <SelectTrigger className="h-7 w-40 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>{BOOKING_STATUSES.map((s) => <SelectItem key={s} value={s}>{BK_STATUS_LABELS[s]}</SelectItem>)}</SelectContent>
                </Select>
              </li>
            ))}
            {data.bookings.length === 0 && <li className="py-2 text-muted-foreground">No bookings — create a quotation, then “Book”.</li>}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
