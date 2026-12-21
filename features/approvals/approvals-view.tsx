"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  XCircle,
  Forward,
  Inbox,
  Send,
  Plus,
  ExternalLink,
  PlayCircle,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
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
  useTeamUsers,
  useCreateActionRequest,
  useActOnRequest,
  DOC_LABEL,
  ACTION_TYPES,
  ACTION_TYPE_LABEL,
  ACTION_CREATE_HREF,
  REQUEST_TEAMS,
  ROLE_LABEL,
  type ApprovalRow,
} from "./queries";

const STATUS_STYLE: Record<string, string> = {
  PENDING: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  IN_PROGRESS: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  APPROVED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  REJECTED: "bg-red-500/15 text-red-600 dark:text-red-400",
  CANCELLED: "bg-muted text-muted-foreground",
};
// Action requests reuse the shared status enum under friendlier labels.
const ACTION_STATUS_LABEL: Record<string, string> = {
  PENDING: "Open",
  IN_PROGRESS: "In progress",
  APPROVED: "Fulfilled",
  REJECTED: "Declined",
  CANCELLED: "Cancelled",
};

function RowHead({ r }: { r: ApprovalRow }) {
  if (r.kind === "ACTION") {
    const href = r.requestType ? ACTION_CREATE_HREF[r.requestType] : null;
    return (
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="bg-violet-500/15 text-violet-700 dark:text-violet-400">
            Request
          </Badge>
          <Badge variant="outline">
            {r.requestType ? ACTION_TYPE_LABEL[r.requestType] : "Request"}
          </Badge>
          <span className="text-sm font-medium">{r.subject}</span>
          {r.title && (
            <span className="text-sm text-muted-foreground">for {r.title}</span>
          )}
        </div>
        {r.details && (
          <p className="mt-1 text-xs text-muted-foreground">{r.details}</p>
        )}
        <p className="mt-1 text-xs text-muted-foreground">
          from <b>{r.requestedByName ?? "—"}</b>
          {" · "}
          {r.assigneeUserId ? (
            <>to <b>{r.assigneeName}</b></>
          ) : (
            <>to the <b>{ROLE_LABEL[r.assigneeRole ?? ""] ?? r.assigneeRole}</b> team</>
          )}
          {" · "}
          {fmtDateTime(r.createdAt)}
          {href && (
            <>
              {" · "}
              <Link href={href} className="text-primary hover:underline">
                open create form <ExternalLink className="inline size-3" />
              </Link>
            </>
          )}
        </p>
      </div>
    );
  }
  // APPROVAL
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2">
        <Badge variant="outline">{DOC_LABEL[r.docType ?? ""] ?? r.docType}</Badge>
        <Link
          href={r.href ?? "#"}
          className="font-mono text-sm font-medium text-primary hover:underline"
        >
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
  );
}

export function ApprovalsView() {
  const waiting = useApprovals("waiting");
  const mine = useApprovals("mine");
  const decide = useDecideApproval();
  const reassign = useReassignApproval();
  const act = useActOnRequest();
  const createReq = useCreateActionRequest();

  const [reject, setReject] = useState<ApprovalRow | null>(null);
  const [reason, setReason] = useState("");
  const [forwardRow, setForwardRow] = useState<ApprovalRow | null>(null);
  const [forwardTo, setForwardTo] = useState("");
  const [declineRow, setDeclineRow] = useState<ApprovalRow | null>(null);
  const [declineNote, setDeclineNote] = useState("");

  // New Request form
  const [newOpen, setNewOpen] = useState(false);
  const [rqType, setRqType] = useState("CREATE_BOM");
  const [rqSubject, setRqSubject] = useState("");
  const [rqFor, setRqFor] = useState("");
  const [rqDetails, setRqDetails] = useState("");
  const [rqSendTo, setRqSendTo] = useState("__default__");

  const approvers = useApproverUsers(forwardRow?.docType ?? undefined);
  const teamUsers = useTeamUsers();

  function resetNew() {
    setRqType("CREATE_BOM");
    setRqSubject("");
    setRqFor("");
    setRqDetails("");
    setRqSendTo("__default__");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            <Inbox className="size-5 text-primary" /> Requests &amp; Approvals
          </h1>
          <p className="text-sm text-muted-foreground">
            Ask another team to do something, approve what&apos;s waiting on you,
            and track what you raised.
          </p>
        </div>
        <Button
          onClick={() => {
            resetNew();
            setNewOpen(true);
          }}
        >
          <Plus className="size-4" /> New Request
        </Button>
      </div>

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
                  <RowHead r={r} />
                  <div className="flex items-center gap-2">
                    {r.kind === "ACTION" ? (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-destructive"
                          onClick={() => {
                            setDeclineNote("");
                            setDeclineRow(r);
                          }}
                        >
                          <XCircle className="size-4" /> Decline
                        </Button>
                        {r.status === "PENDING" && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={act.isPending}
                            onClick={() => act.mutate({ id: r.id, action: "start" })}
                          >
                            <PlayCircle className="size-4" /> Start
                          </Button>
                        )}
                        <Button
                          size="sm"
                          disabled={act.isPending}
                          onClick={() => act.mutate({ id: r.id, action: "fulfil" })}
                        >
                          <CheckCircle2 className="size-4" /> Fulfil
                        </Button>
                      </>
                    ) : (
                      <>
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
                      </>
                    )}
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
                You haven&apos;t raised anything yet. Click{" "}
                <b>New Request</b> to ask a team to do something, or submit a
                document for approval.
              </CardContent>
            </Card>
          ) : (
            mine.data.map((r) => (
              <Card key={r.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <RowHead r={r} />
                  <div className="flex flex-col items-end gap-1">
                    <span
                      className={`inline-flex rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[r.status] ?? ""}`}
                    >
                      {r.kind === "ACTION"
                        ? (ACTION_STATUS_LABEL[r.status] ?? r.status)
                        : r.status}
                    </span>
                    {r.status !== "PENDING" && (r.decidedByName || r.note) && (
                      <span className="text-[11px] text-muted-foreground">
                        {r.decidedByName ? `by ${r.decidedByName}` : ""}
                        {r.note ? ` · "${r.note}"` : ""}
                      </span>
                    )}
                    {r.status === "PENDING" && (
                      <span className="text-[11px] text-muted-foreground">
                        <Send className="mr-1 inline size-3" />
                        with{" "}
                        {r.assigneeName ??
                          `the ${ROLE_LABEL[r.assigneeRole ?? ""] ?? r.assigneeRole} team`}
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* New Request dialog */}
      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New request</DialogTitle>
            <DialogDescription>
              Ask the team that has access to do something for you. It lands in
              their inbox; you track it under My requests.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-1.5">
              <label className="text-sm font-medium">What do you need?</label>
              <Select value={rqType} onValueChange={setRqType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACTION_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <label className="text-sm font-medium">Subject</label>
              <Input
                placeholder="e.g. Need a BoM for the new scooter"
                value={rqSubject}
                onChange={(e) => setRqSubject(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <label className="text-sm font-medium">For (product / item)</label>
              <Input
                placeholder="e.g. Seeka City EV"
                value={rqFor}
                onChange={(e) => setRqFor(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <label className="text-sm font-medium">Details (optional)</label>
              <Textarea
                rows={2}
                placeholder="Anything the team should know…"
                value={rqDetails}
                onChange={(e) => setRqDetails(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <label className="text-sm font-medium">Send to</label>
              <Select value={rqSendTo} onValueChange={setRqSendTo}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__default__">
                    Default team for this request
                  </SelectItem>
                  {REQUEST_TEAMS.map((t) => (
                    <SelectItem key={t.role} value={`role:${t.role}`}>
                      {t.label} team
                    </SelectItem>
                  ))}
                  {(teamUsers.data ?? []).map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name} · {u.role}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={createReq.isPending || !rqSubject.trim() || !rqFor.trim()}
              onClick={() =>
                createReq.mutate(
                  {
                    requestType: rqType,
                    subject: rqSubject.trim(),
                    forTitle: rqFor.trim(),
                    details: rqDetails.trim() || undefined,
                    sendTo: rqSendTo === "__default__" ? undefined : rqSendTo,
                  },
                  { onSuccess: () => setNewOpen(false) },
                )
              }
            >
              {createReq.isPending ? "Sending…" : "Send request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Decline (action request) dialog */}
      <Dialog open={!!declineRow} onOpenChange={(o) => !o && setDeclineRow(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Decline request</DialogTitle>
            <DialogDescription>
              The requester is notified with your reason.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={3}
            placeholder="Reason (optional)…"
            value={declineNote}
            onChange={(e) => setDeclineNote(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeclineRow(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={act.isPending}
              onClick={() =>
                declineRow &&
                act.mutate(
                  { id: declineRow.id, action: "decline", note: declineNote },
                  { onSuccess: () => setDeclineRow(null) },
                )
              }
            >
              Decline
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject (approval) dialog */}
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

      {/* Reassign (approval) dialog */}
      <Dialog open={!!forwardRow} onOpenChange={(o) => !o && setForwardRow(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reassign {forwardRow?.docLabel}</DialogTitle>
            <DialogDescription>
              Forward to another approver, or send it back to the shared queue.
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
                    assigneeUserId: forwardTo === "__shared__" ? null : forwardTo,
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
