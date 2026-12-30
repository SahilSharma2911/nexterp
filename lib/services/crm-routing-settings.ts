import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { canConfigure, type CrmScope } from "@/lib/crm-access";
import { recordAudit } from "@/lib/services/audit-log";
import { DEFAULT_FAIR_CAP_PCT, DEFAULT_ROUTING_WEIGHTS, type RoutingWeights } from "@/lib/crm-rules";

// CRM Settings → Lead routing: how a lead is placed when several dealers
// serve its PIN. Central only; until saved, the defaults apply.

export type RoutingSettings = { mode: "SCORE" | "PRIMARY"; weights: RoutingWeights; fairCapPct: number; updatedBy: string | null; updatedAt: string | null };

const weight = z.number().int().min(0).max(100);
export const routingSettingsSchema = z
  .object({
    mode: z.enum(["SCORE", "PRIMARY"]),
    weights: z.object({ capacity: weight, conversion: weight, speed: weight, fairShare: weight, primary: weight }),
    fairCapPct: z.number().int().min(10).max(100),
  })
  .refine((v) => v.mode === "PRIMARY" || Object.values(v.weights).reduce((t, n) => t + n, 0) === 100, {
    message: "The weights must add up to 100.",
    path: ["weights"],
  });

export async function routingSettings(): Promise<RoutingSettings> {
  const r = await prisma.leadRoutingSettings.findUnique({ where: { scope: "central" } });
  if (!r) return { mode: "SCORE", weights: DEFAULT_ROUTING_WEIGHTS, fairCapPct: DEFAULT_FAIR_CAP_PCT, updatedBy: null, updatedAt: null };
  return {
    mode: r.mode === "PRIMARY" ? "PRIMARY" : "SCORE",
    weights: { capacity: r.wCapacity, conversion: r.wConversion, speed: r.wSpeed, fairShare: r.wFairShare, primary: r.wPrimary },
    fairCapPct: r.fairCapPct,
    updatedBy: r.updatedBy,
    updatedAt: r.updatedAt.toISOString(),
  };
}

export async function getRoutingSettings(s: CrmScope) {
  if (!canConfigure(s)) throw new HttpError(403, "Lead routing is set by the Seeka central team.");
  return routingSettings();
}

export async function saveRoutingSettings(s: CrmScope, raw: unknown) {
  if (!canConfigure(s)) throw new HttpError(403, "Lead routing is set by the Seeka central team.");
  const v = routingSettingsSchema.parse(raw);
  const data = {
    mode: v.mode, fairCapPct: v.fairCapPct, updatedBy: s.userName,
    wCapacity: v.weights.capacity, wConversion: v.weights.conversion, wSpeed: v.weights.speed, wFairShare: v.weights.fairShare, wPrimary: v.weights.primary,
  };
  await prisma.leadRoutingSettings.upsert({ where: { scope: "central" }, update: data, create: { scope: "central", ...data } });
  await recordAudit(prisma, { entity: "LeadRoutingSettings", entityId: "central", entityLabel: "Lead routing", action: "UPDATED", actor: s.userName, detail: v });
  return routingSettings();
}
