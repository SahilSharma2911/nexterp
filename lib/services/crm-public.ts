import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { requireCentral } from "@/lib/crm-scope";
import { canApproveDiscount, type CrmScope } from "@/lib/crm-access";

// Keys for the public lead-capture API (website forms, ad platforms). The
// plain key is shown once; only its SHA-256 hash is stored.

const hash = (key: string) => createHash("sha256").update(key).digest("hex");

/** Central, or a dealership's owner / manager (keys for their own website). */
function requireKeyManager(s: CrmScope) {
  if (s.level === "central") return;
  if (s.level === "dealer" && canApproveDiscount(s) && s.dealerId) return;
  requireCentral(s);
}
/** Keys this user may see: central all; a dealership only its own. */
const keyWhere = (s: CrmScope) => (s.level === "central" ? {} : { dealerId: s.dealerId ?? "__none__" });

export async function createApiKey(s: CrmScope, v: { name: string; source: string; dealerId?: string | null }) {
  requireKeyManager(s);
  // A dealership's key is always its own; central picks (empty = Seeka central).
  let dealerId = s.level === "central" ? v.dealerId || null : s.dealerId;
  if (dealerId && s.level === "central") {
    const d = await prisma.dealer.findUnique({ where: { id: dealerId }, select: { id: true } });
    if (!d) throw new HttpError(422, "That dealership doesn't exist.");
    dealerId = d.id;
  }
  const key = `sk_crm_${randomBytes(24).toString("base64url")}`;
  const row = await prisma.crmApiKey.create({
    data: { name: v.name.trim(), source: v.source.trim(), prefix: key.slice(0, 12), keyHash: hash(key), dealerId },
  });
  await recordAudit(prisma, { entity: "CrmApiKey", entityId: row.id, entityLabel: row.name, action: "CREATED", actor: s.userName, detail: { dealerId } });
  return { id: row.id, name: row.name, key };
}

export async function listApiKeys(s: CrmScope) {
  requireKeyManager(s);
  const rows = await prisma.crmApiKey.findMany({ where: keyWhere(s), orderBy: { createdAt: "desc" } });
  const dealers = await prisma.dealer.findMany({
    where: { id: { in: rows.map((r) => r.dealerId).filter(Boolean) as string[] } }, select: { id: true, name: true },
  });
  const dn = new Map(dealers.map((d) => [d.id, d.name]));
  return rows.map((r) => ({
    id: r.id, name: r.name, prefix: r.prefix, source: r.source, active: r.active,
    dealerId: r.dealerId, owner: r.dealerId ? dn.get(r.dealerId) ?? "—" : "Seeka (central)",
    lastUsedAt: r.lastUsedAt?.toISOString() ?? null, createdAt: r.createdAt.toISOString(),
  }));
}

export async function revokeApiKey(s: CrmScope, id: string) {
  requireKeyManager(s);
  const row = await prisma.crmApiKey.findFirst({ where: { id, ...keyWhere(s) }, select: { id: true } });
  if (!row) throw new HttpError(404, "Key not found");
  await prisma.crmApiKey.update({ where: { id }, data: { active: false } });
  await recordAudit(prisma, { entity: "CrmApiKey", entityId: id, action: "REVOKED", actor: s.userName });
}

/** Resolve an incoming key; throws 401 when missing / unknown / revoked. */
export async function verifyApiKey(key: string | null) {
  if (!key) throw new HttpError(401, "Missing API key (send it in the x-api-key header).");
  const row = await prisma.crmApiKey.findUnique({ where: { keyHash: hash(key.trim()) } });
  if (!row || !row.active) throw new HttpError(401, "Invalid or revoked API key.");
  await enforceRateLimit(row.id);
  return row;
}

/** Requests allowed per key per minute (env CRM_API_RATE_LIMIT, default 60). */
export const RATE_LIMIT_PER_MIN = Math.max(1, Number(process.env.CRM_API_RATE_LIMIT) || 60);

// Fixed 1-minute window per key, counted in the database so it holds across
// every server instance. Both updates are conditional, so concurrent requests
// can't push a key past its limit.
async function enforceRateLimit(keyId: string) {
  const now = new Date();
  const windowFrom = new Date(now.getTime() - 60_000);
  // A fresh window: claim it with count 1.
  const opened = await prisma.crmApiKey.updateMany({
    where: { id: keyId, OR: [{ windowStart: null }, { windowStart: { lt: windowFrom } }] },
    data: { windowStart: now, windowCount: 1, lastUsedAt: now },
  });
  if (opened.count) return;
  // Inside the current window: count it only while under the limit.
  const counted = await prisma.crmApiKey.updateMany({
    where: { id: keyId, windowStart: { gte: windowFrom }, windowCount: { lt: RATE_LIMIT_PER_MIN } },
    data: { windowCount: { increment: 1 }, lastUsedAt: now },
  });
  if (!counted.count)
    throw new HttpError(429, `Rate limit reached (${RATE_LIMIT_PER_MIN} leads a minute for this key) — retry shortly.`);
}
