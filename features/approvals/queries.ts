"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/axios";

export type ApprovalRow = {
  id: string;
  kind: string; // APPROVAL | ACTION
  docType: string | null;
  docId: string | null;
  docLabel: string | null;
  title: string;
  area: string;
  href: string | null;
  requestType: string | null;
  subject: string | null;
  details: string | null;
  refItemId: string | null;
  resultDocType: string | null;
  resultDocId: string | null;
  requestedById: string | null;
  requestedByName: string | null;
  assigneeUserId: string | null;
  assigneeName: string | null;
  assigneeRole: string | null;
  status: string;
  note: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  createdAt: string;
};

export type ApproverUser = {
  id: string;
  name: string;
  email: string;
  role: string;
};

// Action-request types (client copy — the service holds the authoritative map).
export const ACTION_TYPES: {
  value: string;
  label: string;
  createHref: string | null;
}[] = [
  { value: "CREATE_BOM", label: "Create a BoM", createHref: "/manufacturing/bom/new" },
  {
    value: "RAISE_PURCHASE_ORDER",
    label: "Raise a Purchase Order",
    createHref: "/buying/purchase-order/new",
  },
  {
    value: "RAISE_STOCK_ENTRY",
    label: "Raise a Stock Entry",
    createHref: "/stock/stock-entry/new",
  },
  { value: "OTHER", label: "Other request", createHref: null },
];

export const ACTION_TYPE_LABEL: Record<string, string> = Object.fromEntries(
  ACTION_TYPES.map((t) => [t.value, t.label]),
);
export const ACTION_CREATE_HREF: Record<string, string | null> =
  Object.fromEntries(ACTION_TYPES.map((t) => [t.value, t.createHref]));

// Real assignable roles (labels match lib/permissions ROLES).
export const REQUEST_TEAMS: { role: string; label: string }[] = [
  { role: "PRODUCTION", label: "Production" },
  { role: "STORE", label: "Store / Inventory" },
  { role: "RND", label: "R&D" },
  { role: "SELLING", label: "Sales" },
  { role: "ACCOUNTS", label: "Finance / Accounts" },
  { role: "CRM", label: "CRM" },
  { role: "DIRECTOR", label: "Director" },
  { role: "ADMIN", label: "Super Admin" },
];
// Friendly label for a role shown in the inbox meta.
export const ROLE_LABEL: Record<string, string> = Object.fromEntries(
  REQUEST_TEAMS.map((t) => [t.role, t.label]),
);

// Teams that can actually create each doc type (prevents sending to a team that
// could only decline). OTHER may go to anyone.
export const ACTION_TYPE_TEAMS: Record<string, string[]> = {
  CREATE_BOM: ["PRODUCTION", "RND", "ADMIN"],
  RAISE_PURCHASE_ORDER: ["RND", "ADMIN"],
  RAISE_STOCK_ENTRY: ["STORE", "ADMIN"],
  OTHER: REQUEST_TEAMS.map((t) => t.role),
};

// Map a doc type to its own approve/reject endpoints (the real decision still
// runs through each document's handler; the inbox is just a shortcut to them).
export const DOC_LABEL: Record<string, string> = {
  Bom: "BoM",
  PurchaseOrder: "Purchase Order",
  SalesOrder: "Sales Order",
  StockEntry: "Stock Entry",
  Customer: "Customer",
  Supplier: "Supplier",
};

function endpoints(docType: string, id: string) {
  switch (docType) {
    case "Bom":
      return { approve: `/boms/${id}/approve`, reject: `/boms/${id}/reject` };
    case "PurchaseOrder":
      return {
        approve: `/purchase-orders/${id}/approve`,
        reject: `/purchase-orders/${id}/reject`,
      };
    case "SalesOrder":
      return {
        approve: `/sales-orders/${id}/approve`,
        reject: `/sales-orders/${id}/reject`,
      };
    case "Customer":
      return { approve: `/customers/${id}/approve`, reject: `/customers/${id}/reject` };
    case "Supplier":
      return { approve: `/suppliers/${id}/approve`, reject: `/suppliers/${id}/reject` };
    case "StockEntry":
      return {
        approve: `/stock-entries/${id}/decide`,
        reject: `/stock-entries/${id}/decide`,
      };
    default:
      return null;
  }
}

export const approvalKeys = {
  all: ["approvals"] as const,
  list: (scope: string) => ["approvals", scope] as const,
  approvers: (docType?: string) => ["approvals", "approvers", docType] as const,
};

export function useApprovals(scope: "waiting" | "mine" | "handled") {
  return useQuery({
    queryKey: approvalKeys.list(scope),
    queryFn: async () => {
      const { data } = await api.get<ApprovalRow[]>("/approvals", {
        params: { scope },
      });
      return data;
    },
  });
}

export function useApproverUsers(docType?: string) {
  return useQuery({
    queryKey: approvalKeys.approvers(docType),
    queryFn: async () => {
      const { data } = await api.get<ApproverUser[]>(
        "/approvals/approver-users",
        { params: docType ? { docType } : undefined },
      );
      return data;
    },
    staleTime: 60_000,
  });
}

// "Who can approve" label for an area (access-level words), from the matrix.
// Returns "an approver" until loaded. Use for approval notices/labels.
export function useApproverLabel(area: string): string {
  const { data } = useQuery({
    queryKey: ["approver-label", area] as const,
    queryFn: async () => {
      const { data } = await api.get<{ label: string }>("/approvals/label", {
        params: { area },
      });
      return data.label;
    },
    staleTime: 5 * 60_000,
  });
  return data ?? "an approver";
}

export function useDecideApproval() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      row: ApprovalRow;
      decision: "approve" | "reject";
      reason?: string;
    }) => {
      if (!args.row.docType || !args.row.docId)
        throw new Error("This request has no document");
      const ep = endpoints(args.row.docType, args.row.docId);
      if (!ep) throw new Error("Unsupported document type");
      if (args.row.docType === "StockEntry") {
        await api.post(ep.approve, {
          approve: args.decision === "approve",
          reason: args.reason,
        });
      } else {
        await api.post(
          args.decision === "approve" ? ep.approve : ep.reject,
          args.decision === "reject" ? { reason: args.reason } : {},
        );
      }
    },
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: approvalKeys.all });
      toast.success(
        v.decision === "approve" ? "Approved" : "Rejected",
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useReassignApproval() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      id: string;
      assigneeUserId?: string | null;
      assigneeRole?: string | null;
    }) => {
      await api.post(`/approvals/${args.id}/reassign`, {
        assigneeUserId: args.assigneeUserId ?? null,
        assigneeRole: args.assigneeRole ?? null,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: approvalKeys.all });
      toast.success("Reassigned");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useTeamUsers() {
  return useQuery({
    queryKey: ["approvals", "team-users"],
    queryFn: async () => {
      const { data } = await api.get<ApproverUser[]>("/approvals/team-users");
      return data;
    },
    staleTime: 60_000,
  });
}

export function useCreateActionRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      requestType: string;
      subject: string;
      forTitle: string;
      details?: string;
      refItemId?: string;
      draft?: unknown;
      sendTo?: string;
    }) => {
      await api.post("/approvals/action", body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: approvalKeys.all });
      toast.success("Request sent");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useActOnRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      id: string;
      action: "fulfil" | "decline";
      note?: string;
    }) => {
      await api.post(`/approvals/${args.id}/act`, {
        action: args.action,
        note: args.note,
      });
    },
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: approvalKeys.all });
      toast.success(v.action === "fulfil" ? "Marked fulfilled" : "Declined");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
