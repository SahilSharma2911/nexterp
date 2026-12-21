"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/axios";

export type ApprovalRow = {
  id: string;
  docType: string;
  docId: string;
  docLabel: string;
  title: string;
  area: string;
  href: string;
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

// Map a doc type to its own approve/reject endpoints (the real decision still
// runs through each document's handler; the inbox is just a shortcut to them).
export const DOC_LABEL: Record<string, string> = {
  Bom: "BoM",
  PurchaseOrder: "Purchase Order",
  SalesOrder: "Sales Order",
  StockEntry: "Stock Entry",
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

export function useApprovals(scope: "waiting" | "mine") {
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

export function useDecideApproval() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      row: ApprovalRow;
      decision: "approve" | "reject";
      reason?: string;
    }) => {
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
    mutationFn: async (args: { id: string; assigneeUserId: string | null }) => {
      await api.post(`/approvals/${args.id}/reassign`, {
        assigneeUserId: args.assigneeUserId,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: approvalKeys.all });
      toast.success("Reassigned");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
