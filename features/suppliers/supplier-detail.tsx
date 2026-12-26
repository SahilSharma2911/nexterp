"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  BadgeCheck,
  CheckCircle2,
  Download,
  FileText,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  Trash2,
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
import { useCanWrite, useCanApprove, useSession } from "@/components/session-context";
import { useApproverLabel } from "@/features/approvals/queries";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageHeader } from "@/components/page-header";
import { cn } from "@/lib/utils";
import { fmtMoney, fmtDateTime } from "@/lib/format";
import { canSeeFinancialPii } from "@/lib/field-mask";
import {
  useSupplier,
  useSupplierTransactions,
  useSupplierPayments,
  useApproveSupplier,
  useRejectSupplier,
  useSuspendSupplier,
  useReactivateSupplier,
  useSetSupplierBank,
  useDeleteSupplier,
  useAddSupplierDocument,
  useRemoveSupplierDocument,
} from "./queries";
import {
  PARTY_APPROVAL_LABELS,
  SUPPLIER_DOC_TYPES,
  type PartyApprovalStatus,
} from "./schema";
import {
  SuppliedItemsCard,
  SupplierPerformanceCard,
} from "./supplier-p2-cards";

const APPROVAL_STYLE: Record<PartyApprovalStatus, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  APPROVED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  REJECTED: "bg-red-500/15 text-red-600 dark:text-red-400",
  SUSPENDED: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
};

// Build an auth-gated download link from a stored file URL (works for both the
// private S3 bucket and the local dev filesystem). Extracts the storage key
// (path after the host) and routes it through the download proxy.
function downloadHref(fileUrl: string, fileName: string) {
  let key = fileUrl;
  try {
    key = new URL(fileUrl, "http://x").pathname;
  } catch {
    /* already a path */
  }
  key = key.replace(/^\/+/, "");
  return `/api/files/download?key=${encodeURIComponent(key)}&name=${encodeURIComponent(fileName)}`;
}

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium">{value || "—"}</p>
    </div>
  );
}

function DocumentsCard({ supplierId }: { supplierId: string }) {
  const { data: s } = useSupplier(supplierId);
  const canWrite = useCanWrite("buying");
  const add = useAddSupplierDocument();
  const remove = useRemoveSupplierDocument();
  const inputRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState<string>(SUPPLIER_DOC_TYPES[0]);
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
        id: supplierId,
        doc: { docType, fileName: data.fileName, fileUrl: data.url },
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const docs = s?.documents ?? [];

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
                {SUPPLIER_DOC_TYPES.map((t) => (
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
              size="sm"
              disabled={uploading || add.isPending}
              onClick={() => inputRef.current?.click()}
            >
              {uploading || add.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Plus className="size-4" />
              )}
              Add document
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
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="mr-1 text-xs text-muted-foreground">
                    {d.docType}
                  </span>
                  <Button asChild variant="ghost" size="icon" className="size-7">
                    <a
                      href={downloadHref(d.fileUrl, d.fileName)}
                      title="Download"
                    >
                      <Download className="size-4" />
                    </a>
                  </Button>
                  {canWrite && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      disabled={remove.isPending}
                      onClick={() =>
                        remove.mutate({ id: supplierId, docId: d.id })
                      }
                      title="Remove"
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

function docBadge(s: string) {
  const tone =
    s === "APPROVED" || s === "SUBMITTED" || s === "COMPLETED"
      ? "text-emerald-600"
      : s === "REJECTED" || s === "CANCELLED"
        ? "text-red-600"
        : s === "TO_FULFILL" || s === "PENDING"
          ? "text-amber-600"
          : "text-muted-foreground";
  return <span className={cn("text-xs font-medium", tone)}>{s}</span>;
}

function RelatedTransactionsCard({ supplierId }: { supplierId: string }) {
  const { data, isLoading } = useSupplierTransactions(supplierId);
  const pos = data?.purchaseOrders ?? [];
  const receipts = data?.purchaseReceipts ?? [];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Related transactions</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2">
        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            Purchase Orders ({pos.length})
          </p>
          {isLoading ? (
            <Skeleton className="h-20 w-full" />
          ) : pos.length === 0 ? (
            <p className="text-sm text-muted-foreground">None yet.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {pos.slice(0, 8).map((p) => (
                <li key={p.id} className="px-3 py-2 text-sm">
                  <Link
                    href={`/buying/purchase-order/${p.id}`}
                    className="flex items-center justify-between gap-2 hover:underline"
                  >
                    <span className="font-medium text-primary">{p.name}</span>
                    <span className="tabular-nums">{fmtMoney(p.grandTotal)}</span>
                  </Link>
                  <div className="mt-0.5 flex items-center justify-between text-xs text-muted-foreground">
                    <span>{fmtDateTime(p.postingAt)}</span>
                    {docBadge(p.status === "DRAFT" ? p.approvalStatus : p.status)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            Purchase Receipts ({receipts.length})
          </p>
          {isLoading ? (
            <Skeleton className="h-20 w-full" />
          ) : receipts.length === 0 ? (
            <p className="text-sm text-muted-foreground">None yet.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {receipts.slice(0, 8).map((r) => (
                <li key={r.id} className="px-3 py-2 text-sm">
                  <Link
                    href={`/buying/purchase-receipt/${r.id}`}
                    className="flex items-center justify-between gap-2 hover:underline"
                  >
                    <span className="font-medium text-primary">{r.name}</span>
                    <span className="tabular-nums">{fmtMoney(r.totalAmount)}</span>
                  </Link>
                  <div className="mt-0.5 flex items-center justify-between text-xs text-muted-foreground">
                    <span>{fmtDateTime(r.postingAt)}</span>
                    <span className="flex items-center gap-2">
                      {r.rejectedQty > 0 && (
                        <span className="text-red-600">
                          {r.rejectedQty} rejected
                        </span>
                      )}
                      {docBadge(r.status)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function PaymentHistoryCard({ supplierId }: { supplierId: string }) {
  const { role } = useSession();
  const isFinance = canSeeFinancialPii(role);
  const { data: payments = [], isLoading } = useSupplierPayments(
    supplierId,
    isFinance,
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          Payment history
          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">
            finance only
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!isFinance ? (
          <p className="text-sm text-muted-foreground">
            Restricted to the finance team (Accounts / Admin).
          </p>
        ) : isLoading ? (
          <Skeleton className="h-20 w-full" />
        ) : payments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No payments recorded.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {payments.map((p) => (
              <li key={p.id} className="px-3 py-2 text-sm">
                <Link
                  href={`/accounts/payment-entry/${p.id}`}
                  className="flex items-center justify-between gap-2 hover:underline"
                >
                  <span className="font-medium text-primary">{p.name}</span>
                  <span className="tabular-nums">{fmtMoney(p.amount)}</span>
                </Link>
                <div className="mt-0.5 flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {fmtDateTime(p.postingAt)} · {p.account}
                  </span>
                  {docBadge(p.status)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function SupplierDetail({ supplierId }: { supplierId: string }) {
  const canWrite = useCanWrite("buying");
  // Approve rights from the matrix (Buying; bank details also need Finance).
  const canApproveBuying = useCanApprove("buying");
  const canApproveFinance = useCanApprove("accounts");
  const buyingApprovers = useApproverLabel("buying");
  const financeApprovers = useApproverLabel("accounts");
  const router = useRouter();
  const { data: s, isLoading } = useSupplier(supplierId);
  const approve = useApproveSupplier();
  const reject = useRejectSupplier();
  const suspend = useSuspendSupplier();
  const reactivate = useReactivateSupplier();
  const setBank = useSetSupplierBank();
  const del = useDeleteSupplier();
  const [confirm, setConfirm] = useState<null | "delete" | "reject">(null);
  const [act, setAct] = useState<null | "approve" | "suspend" | "reactivate">(
    null,
  );
  const [reason, setReason] = useState("");

  if (isLoading || !s) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const ap = s.approvalStatus;
  // Maker-checker: Procurement creates, Director approves; a supplier with bank
  // details needs Finance (Accounts) to verify. Admin always can.
  const needsFinance = !!(s.bankAccountNo || s.ifsc);
  const canApproveThis = needsFinance ? canApproveFinance : canApproveBuying;
  const reviewerLabel = needsFinance ? financeApprovers : buyingApprovers;
  const addr = [
    s.addressLine1,
    s.addressLine2,
    s.city,
    s.state,
    s.country,
    s.postalCode,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${s.code ? s.code + "  ·  " : ""}${s.supplierName}`}
        subtitle={s.category ?? "Supplier"}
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
                <Link href={`/buying/suppliers/${s.id}/edit`}>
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

      {ap === "REJECTED" && s.rejectedReason && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-300">
          <span className="font-medium">Rejected:</span> {s.rejectedReason}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Identity</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="Category" value={s.category} />
          <Meta label="Group" value={s.supplierGroup} />
          <Meta label="GSTIN" value={s.gstin} />
          <Meta label="PAN" value={s.pan} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Contact &amp; Address</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="Contact person" value={s.contactPerson} />
          <Meta label="Phone" value={s.phone} />
          <Meta label="Email" value={s.email} />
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
          <Meta label="Payment terms" value={s.paymentTerms} />
          <Meta
            label="Credit period"
            value={s.creditDays != null ? `${s.creditDays} days` : null}
          />
          <Meta
            label="Credit limit"
            value={s.creditLimit != null ? fmtMoney(s.creditLimit) : null}
          />
          <Meta label="Min order qty" value={s.minOrderQty ?? null} />
          <Meta label="Delivery terms" value={s.deliveryTerms} />
          <Meta label="Currency" value={s.currency} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Landmark className="size-4" />
            Bank Details
            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">
              restricted access
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="Bank name" value={s.bankName} />
          <Meta label="Account number" value={s.bankAccountNo} />
          <Meta label="IFSC" value={s.ifsc} />
          <div>
            <p className="text-xs text-muted-foreground">Verification (Finance)</p>
            <div className="mt-1 flex items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-sm font-medium",
                  s.bankVerified ? "text-emerald-600" : "text-muted-foreground",
                )}
              >
                <BadgeCheck className="size-4" />
                {s.bankVerified ? "Verified" : "Not verified"}
              </span>
              {canWrite && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={setBank.isPending}
                  onClick={() =>
                    setBank.mutate({ id: s.id, verified: !s.bankVerified })
                  }
                >
                  {s.bankVerified ? "Mark unverified" : "Mark verified"}
                </Button>
              )}
            </div>
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-4">
            Account number &amp; IFSC are shown in full only to Finance / Admin;
            other roles see a masked value.
          </p>
        </CardContent>
      </Card>

      <SuppliedItemsCard supplierId={s.id} />

      <SupplierPerformanceCard supplierId={s.id} />

      <RelatedTransactionsCard supplierId={s.id} />

      <PaymentHistoryCard supplierId={s.id} />

      <DocumentsCard supplierId={s.id} />

      <ConfirmDialog
        open={act !== null}
        onOpenChange={(o) => !o && setAct(null)}
        title={
          act === "approve"
            ? `Approve ${s.supplierName}?`
            : act === "suspend"
              ? `Suspend ${s.supplierName}?`
              : `Reactivate ${s.supplierName}?`
        }
        description={
          act === "approve"
            ? "They'll become selectable on new purchase orders."
            : act === "suspend"
              ? "They won't be usable on new orders until reactivated."
              : "They'll be usable on new orders again."
        }
        confirmLabel={
          act === "approve" ? "Approve" : act === "suspend" ? "Suspend" : "Reactivate"
        }
        destructive={act === "suspend"}
        onConfirm={async () => {
          if (act === "approve") await approve.mutateAsync(s.id);
          else if (act === "suspend") await suspend.mutateAsync(s.id);
          else if (act === "reactivate") await reactivate.mutateAsync(s.id);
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
                ? `Delete ${s.supplierName}?`
                : `Reject ${s.supplierName}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete"
                ? "This permanently removes the supplier. Disable it instead if it has history."
                : "Marks the supplier rejected with a reason."}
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
                  del.mutate(s.id, {
                    onSuccess: () => {
                      setConfirm(null);
                      router.push("/buying/suppliers");
                    },
                  });
                } else {
                  reject.mutate(
                    { id: s.id, reason },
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
