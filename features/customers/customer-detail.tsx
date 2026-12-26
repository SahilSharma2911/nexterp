"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  CheckCircle2,
  FileText,
  Loader2,
  Pencil,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useCanWrite, useCanApprove } from "@/components/session-context";
import { useApproverLabel } from "@/features/approvals/queries";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageHeader } from "@/components/page-header";
import { cn } from "@/lib/utils";
import { fmtMoney } from "@/lib/format";
import {
  useCustomer,
  useApproveCustomer,
  useRejectCustomer,
  useSuspendCustomer,
  useReactivateCustomer,
  useDeleteCustomer,
  useAddCustomerDocument,
  useRemoveCustomerDocument,
} from "./queries";
import {
  CUSTOMER_DOC_TYPES,
  PARTY_APPROVAL_LABELS,
  type PartyApprovalStatus,
} from "./schema";

const APPROVAL_STYLE: Record<PartyApprovalStatus, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  APPROVED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  REJECTED: "bg-red-500/15 text-red-600 dark:text-red-400",
  SUSPENDED: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
};

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium">{value || "—"}</p>
    </div>
  );
}

function DocumentsCard({ customerId }: { customerId: string }) {
  const { data: c } = useCustomer(customerId);
  const canWrite = useCanWrite("selling");
  const add = useAddCustomerDocument();
  const remove = useRemoveCustomerDocument();
  const inputRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState<string>(CUSTOMER_DOC_TYPES[0]);
  const [uploading, setUploading] = useState(false);

  async function handleFile(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/uploads/file", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Upload failed");
      add.mutate({
        id: customerId,
        doc: { docType, fileName: data.fileName, fileUrl: data.url },
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const docs = c?.documents ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Documents</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {canWrite && (
          <div className="flex flex-wrap items-center gap-2">
            <Select value={docType} onValueChange={setDocType}>
              <SelectTrigger className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CUSTOMER_DOC_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
              }}
            />
            <Button
              variant="outline"
              size="sm"
              disabled={uploading || add.isPending}
              onClick={() => inputRef.current?.click()}
            >
              {uploading || add.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Upload className="size-4" />
              )}
              Upload
            </Button>
          </div>
        )}

        {docs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No documents yet.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {docs.map((d) => (
              <li
                key={d.id}
                className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
              >
                <a
                  href={d.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-w-0 items-center gap-2 text-primary hover:underline"
                >
                  <FileText className="size-4 shrink-0" />
                  <span className="truncate">{d.fileName}</span>
                </a>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    {d.docType}
                  </span>
                  {canWrite && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      disabled={remove.isPending}
                      onClick={() =>
                        remove.mutate({ id: customerId, docId: d.id })
                      }
                    >
                      <X className="size-4" />
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function CustomerDetail({ customerId }: { customerId: string }) {
  const canWrite = useCanWrite("selling");
  // Approve rights from the matrix (Selling; a credit limit also needs Finance).
  const canApproveSelling = useCanApprove("selling");
  const canApproveFinance = useCanApprove("accounts");
  const sellingApprovers = useApproverLabel("selling");
  const financeApprovers = useApproverLabel("accounts");
  const router = useRouter();
  const { data: c, isLoading } = useCustomer(customerId);
  const approve = useApproveCustomer();
  const reject = useRejectCustomer();
  const suspend = useSuspendCustomer();
  const reactivate = useReactivateCustomer();
  const del = useDeleteCustomer();
  const [confirm, setConfirm] = useState<null | "delete" | "reject">(null);
  const [act, setAct] = useState<null | "approve" | "suspend" | "reactivate">(
    null,
  );
  const [reason, setReason] = useState("");

  if (isLoading || !c) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const ap = c.approvalStatus;
  // Maker-checker: Sales creates, Director approves; a customer with a credit
  // limit needs Finance (Accounts) for the credit terms. Admin always can.
  const needsFinance = (c.creditLimit ?? 0) > 0;
  const canApproveThis = needsFinance ? canApproveFinance : canApproveSelling;
  const reviewerLabel = needsFinance ? financeApprovers : sellingApprovers;
  const addr = [
    c.addressLine1,
    c.addressLine2,
    c.city,
    c.state,
    c.country,
    c.postalCode,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${c.code ? c.code + "  ·  " : ""}${c.customerName}`}
        subtitle={c.classification ?? "Customer"}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex rounded px-2 py-0.5 text-xs font-medium",
                APPROVAL_STYLE[ap],
              )}
            >
              {PARTY_APPROVAL_LABELS[ap]}
            </span>

            {(ap === "DRAFT" || ap === "REJECTED") &&
              (canWrite || canApproveThis) && (
                <>
                  <Button
                    variant="outline"
                    className="text-destructive"
                    onClick={() => {
                      setReason("");
                      setConfirm("reject");
                    }}
                  >
                    <XCircle className="size-4" />
                    Reject
                  </Button>
                  {canApproveThis ? (
                    <Button disabled={approve.isPending} onClick={() => setAct("approve")}>
                      <CheckCircle2 className="size-4" />
                      Approve
                    </Button>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      Awaiting {reviewerLabel} approval
                    </span>
                  )}
                </>
              )}
            {canWrite && ap === "APPROVED" && (
              <Button
                variant="outline"
                disabled={suspend.isPending}
                onClick={() => setAct("suspend")}
              >
                Suspend
              </Button>
            )}
            {canWrite && ap === "SUSPENDED" && (
              <Button
                disabled={reactivate.isPending}
                onClick={() => setAct("reactivate")}
              >
                Reactivate
              </Button>
            )}

            {canWrite && (
              <Button asChild variant="outline">
                <Link href={`/selling/customers/${c.id}/edit`}>
                  <Pencil className="size-4" />
                  Edit
                </Link>
              </Button>
            )}
            {canWrite && (
              <Button
                variant="outline"
                className="text-destructive"
                onClick={() => setConfirm("delete")}
              >
                <Trash2 className="size-4" />
                Delete
              </Button>
            )}
          </div>
        }
      />

      {ap === "REJECTED" && c.rejectedReason && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-300">
          <span className="font-medium">Rejected:</span> {c.rejectedReason}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Identity</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="Classification" value={c.classification} />
          <Meta label="Territory" value={c.territory} />
          <Meta label="GSTIN" value={c.gstin} />
          <Meta label="Group" value={c.customerGroup} />
          <Meta
            label="Linked Dealer"
            value={
              c.dealerId ? (
                <Link
                  href={`/dms/dealers/${c.dealerId}`}
                  className="text-primary hover:underline"
                >
                  {c.dealerName ?? "Dealer"}
                </Link>
              ) : null
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Contact &amp; Address</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="Contact person" value={c.contactPerson} />
          <Meta label="Phone" value={c.phone} />
          <Meta label="Email" value={c.email} />
          <div className="sm:col-span-2 lg:col-span-4">
            <Meta label="Address" value={addr} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Commercial Terms</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="Price list" value={c.priceList} />
          <Meta
            label="Discount"
            value={c.discountPct != null ? `${c.discountPct}%` : null}
          />
          <Meta label="Payment terms" value={c.paymentTerms} />
          <Meta
            label="Credit period"
            value={c.creditDays != null ? `${c.creditDays} days` : null}
          />
          <Meta
            label="Credit limit"
            value={c.creditLimit != null ? fmtMoney(c.creditLimit) : null}
          />
        </CardContent>
      </Card>

      <DocumentsCard customerId={c.id} />

      <ConfirmDialog
        open={act !== null}
        onOpenChange={(o) => !o && setAct(null)}
        title={
          act === "approve"
            ? `Approve ${c.customerName}?`
            : act === "suspend"
              ? `Suspend ${c.customerName}?`
              : `Reactivate ${c.customerName}?`
        }
        description={
          act === "approve"
            ? "They'll become selectable on new sales orders."
            : act === "suspend"
              ? "They won't be usable on new orders until reactivated."
              : "They'll be usable on new orders again."
        }
        confirmLabel={
          act === "approve" ? "Approve" : act === "suspend" ? "Suspend" : "Reactivate"
        }
        destructive={act === "suspend"}
        onConfirm={async () => {
          if (act === "approve") await approve.mutateAsync(c.id);
          else if (act === "suspend") await suspend.mutateAsync(c.id);
          else if (act === "reactivate") await reactivate.mutateAsync(c.id);
        }}
      />

      <AlertDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "delete"
                ? `Delete ${c.customerName}?`
                : `Reject ${c.customerName}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete"
                ? "This permanently removes the customer. Disable it instead if it has history."
                : "Marks the customer rejected with a reason."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {confirm === "reject" && (
            <Textarea
              rows={3}
              placeholder="Reason for rejection (optional)…"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction
              disabled={del.isPending || reject.isPending}
              onClick={(ev) => {
                ev.preventDefault();
                if (confirm === "delete") {
                  del.mutate(c.id, {
                    onSuccess: () => {
                      setConfirm(null);
                      router.push("/selling/customers");
                    },
                  });
                } else {
                  reject.mutate(
                    { id: c.id, reason },
                    { onSuccess: () => setConfirm(null) },
                  );
                }
              }}
            >
              {confirm === "delete" ? "Delete" : "Reject"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
