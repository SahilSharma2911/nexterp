import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { requireCentral } from "@/lib/crm-scope";
import type { CrmScope } from "@/lib/crm-access";

// Keys for the public lead-capture API (website forms, ad platforms). The
// plain key is shown once; only its SHA-256 hash is stored.

const hash = (key: string) => createHash("sha256").update(key).digest("hex");

export async function createApiKey(s: CrmScope, v: { name: string; source: string }) {
  requireCentral(s);
  const key = `sk_crm_${randomBytes(24).toString("base64url")}`;
  const row = await prisma.crmApiKey.create({
    data: { name: v.name.trim(), source: v.source.trim(), prefix: key.slice(0, 12), keyHash: hash(key) },
  });
  await recordAudit(prisma, { entity: "CrmApiKey", entityId: row.id, entityLabel: row.name, action: "CREATED", actor: s.userName });
  return { id: row.id, name: row.name, key };
}

export async function listApiKeys(s: CrmScope) {
  requireCentral(s);
  const rows = await prisma.crmApiKey.findMany({ orderBy: { createdAt: "desc" } });
  return rows.map((r) => ({
    id: r.id, name: r.name, prefix: r.prefix, source: r.source, active: r.active,
    lastUsedAt: r.lastUsedAt?.toISOString() ?? null, createdAt: r.createdAt.toISOString(),
  }));
}

export async function revokeApiKey(s: CrmScope, id: string) {
  requireCentral(s);
  await prisma.crmApiKey.update({ where: { id }, data: { active: false } });
  await recordAudit(prisma, { entity: "CrmApiKey", entityId: id, action: "REVOKED", actor: s.userName });
}

/** Resolve an incoming key; throws 401 when missing / unknown / revoked. */
export async function verifyApiKey(key: string | null) {
  if (!key) throw new HttpError(401, "Missing API key (send it in the x-api-key header).");
  const row = await prisma.crmApiKey.findUnique({ where: { keyHash: hash(key.trim()) } });
  if (!row || !row.active) throw new HttpError(401, "Invalid or revoked API key.");
  await prisma.crmApiKey.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } });
  return row;
}
