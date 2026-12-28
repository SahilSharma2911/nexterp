"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, PackageCheck, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Combobox } from "@/components/ui/combobox";
import { useCustomerOptions } from "@/features/customers/queries";
import { useWarehouseOptions } from "@/features/warehouses/queries";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageHeader } from "@/components/page-header";
import { useCanWrite } from "@/components/session-context";
import { useApproverLabel } from "@/features/approvals/queries";
import { fmtDateTime } from "@/lib/format";
import {
  useApproveItemRequest,
  useCancelItemRequest,
  useFulfilItemRequest,
  useItemRequest,
  useRejectItemRequest,
  useSetItemRequestParty,
} from "./queries";
import { CHANNEL_LABELS, PRIORITY_LABELS, STATUS_LABELS, USAGE_LABELS } from "./schema";
import { PRIORITY_CLASS, STATUS_CLASS } from "./item-requests-view";

const n = (v: number) => v.toLocaleString("en-IN", { maximumFractionDigits: 3 });

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium">{value ?? "—"}</p>
    </div>
  );
}

const NOTE_TONE = {
  amber:
    "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300",
  emerald:
    "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300",
  rose: "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300",
  slate:
    "border-border bg-muted/40 text-muted-foreground",
} as const;

// A consistent top banner that spells out who's responsible for reviewing this
// request and where it currently stands — the reviewer comes from the approval
// matrix (dynamic), falling back to whoever actually decided it.
function ReviewerNote({
  status,
  approver,
  decidedBy,
}: {
  status: string;
  approver: string;
  decidedBy?: string | null;
}) {
  const by = decidedBy || approver;
  let tone: keyof typeof NOTE_TONE = "slate";
  let body: React.ReactNode = null;

  if (status === "PENDING") {
    tone = "amber";
    body = (
      <>
        <span className="font-medium">Awaiting review</span> —{" "}
        <span className="font-medium">{approver}</span> will approve or reject
        this request. Nothing is reserved until then.
      </>
    );
  } else if (status === "APPROVED" || status === "PARTIALLY_APPROVED") {
    tone = "emerald";
    body = (
      <>
        <span className="font-medium">Reviewed by {by}</span> —{" "}
        {status === "PARTIALLY_APPROVED" ? "partly approved" : "approved"} and
        the approved quantity is reserved, ready to fulfil.
      </>
    );
  } else if (status === "REJECTED") {
    tone = "rose";
    body = (
      <>
        <span className="font-medium">Reviewed by {by}</span> — rejected. Nothing
        moved.
      </>
    );
  } else if (status === "FULFILLED") {
    tone = "emerald";
    body = (
      <>
        <span className="font-medium">Reviewed by {by}</span> — fulfilled and
        stock has moved.
      </>
    );
  } else if (status === "CANCELLED") {
    tone = "slate";
    body = (
      <>
        <span className="font-medium">Cancelled</span> — any reserved stock was
        released.
      </>
    );
  } else {
    return null;
  }

  return (
    <div className={`rounded-lg border px-4 py-2.5 text-sm ${NOTE_TONE[tone]}`}>
      {body}
    </div>
  );
}

export function ItemRequestDetail({ id }: { id: string }) {
  const canWrite = useCanWrite("stock");
  // Who's responsible for reviewing this request (dynamic, from the matrix).
  const approver = useApproverLabel("stock");
  const { data: r, isLoading } = useItemRequest(id);
  const approve = useApproveItemRequest(id);
  const reject = useRejectItemRequest(id);
  const cancel = useCancelItemRequest(id);
  const fulfil = useFulfilItemRequest(id);
  const setParty = useSetItemRequestParty(id);
  const { data: customers = [] } = useCustomerOptions();
  const { data: warehouses = [] } = useWarehouseOptions();
  const [approveQty, setApproveQty] = useState<Record<string, number>>({});
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [confirmingApprove, setConfirmingApprove] = useState(false);
  const [approveNote, setApproveNote] = useState("");
  const [confirmingFulfil, setConfirmingFulfil] = useState(false);
  const [fulfilNote, setFulfilNote] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  // Draft for the customer / dealer-warehouse editor (null = "use what's set").
  const [partyDraft, setPartyDraft] = useState<string | null>(null);

  if (isLoading || !r) return <Skeleton className="h-64 w-full" />;

  const pending = r.status === "PENDING";
  const approved = r.status === "APPROVED" || r.status === "PARTIALLY_APPROVED";
  const open = pending || approved;
  const isDealer = r.channel === "DEALER" || r.channel === "DISTRIBUTOR";
  const isSale = r.channel === "INDEPENDENT_CUSTOMER";
  // Default suggestion: as much as available, capped at what was asked.
  const suggest = (l: (typeof r.lines)[number]) =>
    approveQty[l.id] ?? Math.min(l.requestedQty, l.available);
  const shortage = r.lines.reduce(
    (s, l) => s + Math.max(0, l.requestedQty - (pending ? suggest(l) : l.approvedQty)),
    0,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={r.name}
        subtitle={`${CHANNEL_LABELS[r.channel]}${r.party ? ` · ${r.party}` : ""}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className={PRIORITY_CLASS[r.priority]}>
              {PRIORITY_LABELS[r.priority]}
            </Badge>
            <Badge variant="outline" className={STATUS_CLASS[r.status]}>
              {STATUS_LABELS[r.status]}
            </Badge>
            {canWrite && open && (
              <Button variant="outline" size="sm" onClick={() => setConfirmCancel(true)}>
                Cancel request
              </Button>
            )}
          </div>
        }
      />

      {/* Who reviews this — dynamic reviewer / decided-by, shown up top. */}
      <ReviewerNote
        status={r.status}
        approver={approver}
        decidedBy={r.decidedBy}
      />

      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="Requested for" value={CHANNEL_LABELS[r.channel]} />
          <Meta label="Party" value={r.party} />
          <Meta
            label="Usage"
            value={r.usage ? USAGE_LABELS[r.usage] : "As per channel"}
          />
          <Meta label="Reference" value={r.referenceNo} />
          <Meta
            label="Required by"
            value={r.requiredBy ? new Date(r.requiredBy).toLocaleDateString("en-IN") : null}
          />
          <Meta label="Supply from" value={r.sourceWarehouse} />
          {isDealer && <Meta label="Deliver into" value={r.targetWarehouse ?? "Not set"} />}
          <Meta label="Raised" value={`${fmtDateTime(r.createdAt)}${r.requestedBy ? ` · ${r.requestedBy}` : ""}`} />
          {r.decidedAt && (
            <Meta label="Decided" value={`${fmtDateTime(r.decidedAt)}${r.decidedBy ? ` · ${r.decidedBy}` : ""}`} />
          )}
          {r.fulfilmentEntryNo && <Meta label="Fulfilled by stock entry" value={r.fulfilmentEntryNo} />}
          {r.receivedAt && (
            <Meta label="Received by dealer" value={fmtDateTime(r.receivedAt)} />
          )}
          {r.rejectionReason && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Meta label="Rejection reason" value={r.rejectionReason} />
            </div>
          )}
          {r.remarks && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Meta label="Remarks (from requester)" value={r.remarks} />
            </div>
          )}
          {r.approvalNote && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Meta label="Approver's note" value={r.approvalNote} />
            </div>
          )}
          {r.receiptNote && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Meta label="Dealer's receipt note" value={r.receiptNote} />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Set / change the party before fulfilling — so an independent sale's
          customer (or a dealer's delivery warehouse) can be supplied here even
          if it was skipped when the request was raised. */}
      {canWrite && open && (isSale || isDealer) && (
        <Card className="gap-3">
          <CardHeader>
            <CardTitle className="text-sm">
              {isSale ? "Customer (who's buying)" : "Deliver into (dealer warehouse)"}
              {((isSale && !r.customerId) || (isDealer && !r.targetWarehouseId)) && (
                <span className="ml-2 text-xs font-normal text-amber-600 dark:text-amber-400">
                  — required before you can fulfil
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-end gap-3">
            <div className="min-w-[260px] flex-1">
              <Combobox
                options={
                  isSale
                    ? customers.map((c) => ({ value: c.id, label: c.customerName }))
                    : warehouses.map((w) => ({ value: w.id, label: w.warehouseName }))
                }
                value={
                  partyDraft ??
                  (isSale ? r.customerId : r.targetWarehouseId) ??
                  ""
                }
                onChange={setPartyDraft}
                placeholder={isSale ? "Pick the customer…" : "Pick the warehouse…"}
                searchPlaceholder={isSale ? "Search customers…" : "Search warehouses…"}
              />
            </div>
            <Button
              disabled={
                setParty.isPending ||
                !(partyDraft ?? (isSale ? r.customerId : r.targetWarehouseId))
              }
              onClick={() =>
                setParty.mutate(
                  isSale
                    ? { customerId: partyDraft ?? r.customerId }
                    : { targetWarehouseId: partyDraft ?? r.targetWarehouseId },
                  { onSuccess: () => setPartyDraft(null) },
                )
              }
            >
              {setParty.isPending ? "Saving…" : "Save"}
            </Button>
          </CardContent>
        </Card>
      )}

      <Card className="gap-3">
        <CardHeader>
          <CardTitle className="text-sm">
            {pending ? "Stock availability check" : "Items"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead className="text-right">Requested</TableHead>
                  <TableHead className="text-right">Available now</TableHead>
                  <TableHead className="text-right">{pending ? "Approve" : "Approved"}</TableHead>
                  <TableHead className="text-right">Shortage</TableHead>
                  <TableHead className="text-right">Fulfilled</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {r.lines.map((l) => {
                  const give = pending ? suggest(l) : l.approvedQty;
                  const short = Math.max(0, l.requestedQty - give);
                  return (
                    <TableRow key={l.id}>
                      <TableCell>
                        <Link
                          href={`/stock/items/${l.itemId}?tab=inventory`}
                          className="font-mono text-xs text-primary hover:underline"
                        >
                          {l.itemCode}
                        </Link>
                        <p className="text-sm">{l.itemName}</p>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {n(l.requestedQty)} {l.uom}
                      </TableCell>
                      <TableCell
                        className={
                          "text-right tabular-nums " +
                          (l.available < l.requestedQty && pending ? "text-rose-600" : "")
                        }
                      >
                        {n(l.available)}
                      </TableCell>
                      <TableCell className="text-right">
                        {pending && canWrite ? (
                          <Input
                            type="number"
                            min={0}
                            max={Math.min(l.requestedQty, l.available)}
                            step="any"
                            className="ml-auto w-24 text-right"
                            value={give}
                            onChange={(e) =>
                              setApproveQty((s) => ({ ...s, [l.id]: Number(e.target.value) }))
                            }
                          />
                        ) : (
                          <span className="tabular-nums">{n(l.approvedQty)}</span>
                        )}
                      </TableCell>
                      <TableCell
                        className={"text-right tabular-nums " + (short > 0 ? "text-rose-600" : "")}
                      >
                        {short > 0 ? n(short) : "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{n(l.fulfilledQty)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {shortage > 0 && open && (
            <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
              Short by {n(shortage)} units — raise a{" "}
              <Link href="/buying/purchase-order/new" className="font-medium underline">
                purchase order
              </Link>{" "}
              or plan production for the rest.
            </p>
          )}

          {canWrite && pending && !rejecting && (
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setRejecting(true)}>
                <X className="size-4" />
                Reject
              </Button>
              <Button
                disabled={approve.isPending}
                onClick={() => {
                  setApproveNote("");
                  setConfirmingApprove(true);
                }}
              >
                <Check className="size-4" />
                {shortage > 0 ? "Approve partly & allocate" : "Approve & allocate"}
              </Button>
            </div>
          )}

          <ConfirmDialog
            open={confirmingApprove}
            onOpenChange={setConfirmingApprove}
            title={shortage > 0 ? "Approve partly & allocate?" : "Approve & allocate?"}
            description="The approved quantity is reserved from stock, ready to fulfil. Add a note if you want (shared with the dealer)."
            confirmLabel="Approve & allocate"
            destructive={false}
            onConfirm={() =>
              approve.mutateAsync({
                lines: r.lines.map((l) => ({ lineId: l.id, qty: suggest(l) })),
                note: approveNote.trim() || undefined,
              })
            }
          >
            <div className="space-y-1.5">
              <Label>Note (optional)</Label>
              <Textarea
                rows={2}
                value={approveNote}
                onChange={(e) => setApproveNote(e.target.value)}
                placeholder="e.g. dispatching from main store today…"
              />
            </div>
          </ConfirmDialog>

          {canWrite && pending && rejecting && (
            <div className="space-y-2 rounded-lg border p-3">
              <p className="text-sm font-medium">Reason for rejecting</p>
              <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setRejecting(false)}>
                  Back
                </Button>
                <Button
                  variant="destructive"
                  disabled={!reason.trim() || reject.isPending}
                  onClick={() => reject.mutate(reason)}
                >
                  Reject request
                </Button>
              </div>
            </div>
          )}

          {canWrite && approved && (
            <div className="flex flex-wrap items-center justify-end gap-3">
              <p className="text-sm text-muted-foreground">
                {isDealer
                  ? `Transfers the approved qty into ${r.targetWarehouse ?? "the dealer warehouse"} (stock transfer, not a sale).`
                  : isSale
                    ? "Raises a Delivery Note and dispatches the approved qty as a sale."
                    : "Issues the approved qty out of the source warehouse for consumption."}
              </p>
              <Button
                disabled={fulfil.isPending}
                onClick={() => {
                  setFulfilNote("");
                  setConfirmingFulfil(true);
                }}
              >
                <PackageCheck className="size-4" />
                {fulfil.isPending ? "Posting…" : "Fulfil & move stock"}
              </Button>
            </div>
          )}

          <ConfirmDialog
            open={confirmingFulfil}
            onOpenChange={setConfirmingFulfil}
            title="Fulfil & move stock?"
            description="This posts the stock movement out of the source warehouse. Add a dispatch note if you want (shared with the dealer)."
            confirmLabel="Fulfil & move stock"
            destructive={false}
            onConfirm={() => fulfil.mutateAsync(fulfilNote.trim() || undefined)}
          >
            <div className="space-y-1.5">
              <Label>Dispatch note (optional)</Label>
              <Textarea
                rows={2}
                value={fulfilNote}
                onChange={(e) => setFulfilNote(e.target.value)}
                placeholder="e.g. sent via Blue Dart, 2 boxes…"
              />
            </div>
          </ConfirmDialog>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title={<>Cancel {r.name}?</>}
        description={<>Any stock reserved for this request is released back to available.</>}
        onConfirm={async () => {
          await cancel.mutateAsync();
        }}
      />
    </div>
  );
}
