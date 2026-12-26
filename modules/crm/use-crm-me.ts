"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/axios";

export type CrmMe = {
  userId: string;
  level: "central" | "region" | "dealer" | "sales";
  crmRole: string | null;
  dealerId: string | null;
  canConfigure: boolean;
  canAssignDealer: boolean;
  canAssignSalesperson: boolean;
  canRespond: boolean;
  canApproveDiscount: boolean;
};

export function useCrmMe(enabled = true) {
  return useQuery({
    queryKey: ["crm", "me"],
    queryFn: async () => (await api.get<CrmMe>("/crm/me")).data,
    staleTime: 5 * 60_000,
    enabled,
  });
}

/** The axios interceptor already turns API errors into Error(message). */
export const errMsg = (e: unknown, fallback = "Something went wrong") =>
  e instanceof Error && e.message ? e.message : fallback;
