import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  DispositionValues,
  RejectionEvent,
  RejectionRow,
  ReportDamageValues,
} from "./schema";

type Register = { open: RejectionRow[]; events: RejectionEvent[] };

async function post(url: string, body: unknown) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new Error(j.message || j.error || "Request failed");
  }
  return r.json();
}

export function useRejections() {
  return useQuery<Register>({
    queryKey: ["rejections"],
    queryFn: async () => {
      const r = await fetch("/api/stock/rejections", { cache: "no-store" });
      if (!r.ok) return { open: [], events: [] };
      return r.json();
    },
  });
}

// Reporting / scrapping / restoring all touch item balances, so refresh the
// item inventory panels alongside the register.
function useRejectionMutation(url: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: ReportDamageValues | DispositionValues) =>
      post(url, values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rejections"] });
      qc.invalidateQueries({ queryKey: ["items"] });
    },
  });
}

export function useReportDamage() {
  return useRejectionMutation("/api/stock/rejections");
}
export function useScrapDamaged() {
  return useRejectionMutation("/api/stock/rejections/scrap");
}
export function useRestoreDamaged() {
  return useRejectionMutation("/api/stock/rejections/restore");
}
