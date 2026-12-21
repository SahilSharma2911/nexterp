"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, XCircle, Forward, Inbox, Send } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fmtDateTime } from "@/lib/format";
import {
  useApprovals,
  useApproverUsers,
  useDecideApproval,
  useReassignApproval,
  DOC_LABEL,
  type ApprovalRow,
} from "./queries";

const STATUS_STYLE: Record<string, string> = {
  PENDING: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  APPROVED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  REJECTED: "bg-red-500/15 text-red-600 dark:text-red-400",
  CANCELLED: "bg-muted text-muted-foreground",
};

export function ApprovalsView() {
  const waiting = useApprovals("waiting");
  const mine = useApprovals("mine");
  const decide = useDecideApproval();
  const reassign = useReassignApproval();

  const [reject, setReject] = useState<ApprovalRow | null>(null);
  const [reason, setReason] = useState("");
  const [forwardRow, setForwardRow] = useState<ApprovalRow | null>(null);
  const [forwardTo, setForwardTo] = useState("");

  const approvers = useApproverUsers(forwardRow?.docType);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold">
          <Inbox className="size-5 text-primary" /> Approvals
        </h1>
        <p className="text-sm text-muted-foreground">
          Requests waiting on you, and the status of requests you raised.
        </p>
      </div>

      {/* Where requests come from — you raise one by submitting a document. */}
      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="flex items-start gap-3">
            <Send className="mt-0.5 size-4 shrink-0 text-primary" />
            <div>
              <p className="text-sm font-medium">Raise a request</p>
              <p className="text-xs text-muted-foreground">
                Open a document and click{" "}
                <b>Submit for approval</b> — it shows up here for the approver.
                There&apos;s no separate form; a request is always about a
                document.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href="/manufacturing/bom">BoM</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/buying/purchase-order">Purchase Order</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/stock/stock-entry">Stock Entry</Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="waiting">
        <TabsList>
          <TabsTrigger value="waiting">
            Waiting on me
            {waiting.data && waiting.data.length > 0 && (
              <span className="ml-2 rounded-full bg-amber-500/20 px-1.5 text-xs text-amber-700 dark:text-amber-400">
                {waiting.data.length}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="mine">My requests</TabsTrigger>
        </TabsList>

        {/* Waiting on me */}
        <TabsContent value="waiting" className="space-y-3">
          {waiting.isLoading ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Loading…</p>
          ) : !waiting.data?.length ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                Nothing waiting on you. 🎉
              </CardContent>
            </Card>
          ) : (
            waiting.data.map((r) => (
              <Card key={r.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{DOC_LABEL[r.docType] ?? r.docType}</Badge>
                      <Link href={r.href} className="font-mono text-sm font-medium text-primary hover:underline">
                        {r.docLabel}
                      </Link>
                      <span className="text-sm text-muted-foreground">{r.title}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      from <b>{r.requestedByName ?? "—"}</b>
                      {" · "}
                      {r.assigneeUserId ? (
                        <>directed to <b>{r.assigneeName}</b></>
                      ) : (
                        <>shared queue ({r.assigneeRole})</>
                      )}
                      {" · "}
                      {fmtDateTime(r.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setForwardTo("");
                        setForwardRow(r);
                      }}
                    >
                      <Forward className="size-4" /> Reassign
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-destructive"
                      onClick={() => {
                        setReason("");
                        setReject(r);
                      }}
                    >
                      <XCircle className="size-4" /> Reject
                    </Button>
                    <Button
                      size="sm"
                      disabled={decide.isPending}
                      onClick={() => decide.mutate({ row: r, decision: "approve" })}
                    >
                      <CheckCircle2 className="size-4" /> Approve
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* My requests */}
        <TabsContent value="mine" className="space-y-3">
          {mine.isLoading ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Loading…</p>
          ) : !mine.data?.length ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                You haven&apos;t raised any approval requests yet.
              </CardContent>
            </Card>
          ) : (
            mine.data.map((r) => (
              <Card key={r.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{DOC_LABEL[r.docType] ?? r.docType}</Badge>
                      <Link href={r.href} className="font-mono text-sm font-medium text-primary hover:underline">
                        {r.docLabel}
                      </Link>
                      <span className="text-sm text-muted-foreground">{r.title}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {r.status === "PENDING" ? (
                        <>
                          <Send className="mr-1 inline size-3" />
                          with{" "}
                          <b>{r.assigneeName ?? `any ${r.assigneeRole}`}</b>
                        </>
                      ) : (
                        <>
                          {r.decidedByName ? `by ${r.decidedByName}` : ""}
                          {r.decidedAt ? ` · ${fmtDateTime(r.decidedAt)}` : ""}
                          {r.note ? ` · "${r.note}"` : ""}
                        </>
                      )}
                    </p>
                  </div>
                  <span
                    className={`inline-flex rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[r.status] ?? ""}`}
                  >
                    {r.status}
                  </span>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* Reject dialog */}
      <Dialog open={!!reject} onOpenChange={(o) => !o && setReject(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject {reject?.docLabel}</DialogTitle>
            <DialogDescription>
              The requester is notified and can edit &amp; resubmit.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={3}
            placeholder="Reason (optional)…"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setReject(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={decide.isPending}
              onClick={() =>
                reject &&
                decide.mutate(
                  { row: reject, decision: "reject", reason },
                  { onSuccess: () => setReject(null) },
                )
              }
            >
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reassign dialog */}
      <Dialog open={!!forwardRow} onOpenChange={(o) => !o && setForwardRow(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reassign {forwardRow?.docLabel}</DialogTitle>
            <DialogDescription>
              Forward this request to another approver, or send it back to the
              shared queue.
            </DialogDescription>
          </DialogHeader>
          <Select value={forwardTo} onValueChange={setForwardTo}>
            <SelectTrigger>
              <SelectValue placeholder="Choose an approver…" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__shared__">Shared queue (any eligible)</SelectItem>
              {(approvers.data ?? []).map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name} · {u.role}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button variant="outline" onClick={() => setForwardRow(null)}>
              Cancel
            </Button>
            <Button
              disabled={!forwardTo || reassign.isPending}
              onClick={() =>
                forwardRow &&
                reassign.mutate(
                  {
                    id: forwardRow.id,
                    assigneeUserId:
                      forwardTo === "__shared__" ? null : forwardTo,
                  },
                  { onSuccess: () => setForwardRow(null) },
                )
              }
            >
              Reassign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
