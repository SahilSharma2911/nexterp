import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { notify } from "@/lib/services/crm-notifications";
import { captureLead } from "@/lib/services/crm-leads";
import { open, seal } from "@/lib/secret-box";
import { canApproveDiscount, leadWhere, type CrmScope } from "@/lib/crm-access";

// Meta (Facebook / Instagram) Lead Ads → CRM leads.
//
//   1. Central sets up ONE Meta app for the network (App ID + App secret); Meta
//      calls our webhook (/api/public/meta/leads) for every new lead on any
//      page that app is subscribed to. The app secret proves a call is Meta's.
//   2. A page is connected by Seeka central (its leads are routed by PIN like
//      any website lead) or by a dealership owner / manager (its leads go
//      straight to that dealership). One page feeds exactly one owner.
//   3. The webhook only carries the lead's id. Each one is written to
//      MetaLeadEvent first (unique on the Meta lead id → a re-sent webhook or a
//      "fetch missed leads" run never makes a second lead), then the details
//      are fetched with the page's token and captured. Anything that fails stays
//      FAILED with the reason, and is retried by the scheduler or by hand.

const GRAPH = "https://graph.facebook.com/v21.0";
const MAX_ATTEMPTS = 5;
/** A claim older than this was abandoned (crash / timeout) and may be retried. */
const STALE_CLAIM_MS = 10 * 60_000;

// ── Graph API ────────────────────────────────────────────────────────────────
export class MetaError extends Error {
  constructor(message: string, public code?: number, public subcode?: number) {
    super(message);
  }
  /** The page token expired or was revoked — the page must be reconnected. */
  get tokenProblem() {
    return this.code === 190 || this.code === 102 || this.code === 10 || this.code === 200;
  }
}

async function graph<T>(path: string, token: string, init?: { method?: string; params?: Record<string, string> }): Promise<T> {
  const url = new URL(`${GRAPH}/${path.replace(/^\//, "")}`);
  for (const [k, v] of Object.entries(init?.params ?? {})) url.searchParams.set(k, v);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  let res: Response;
  try {
    res = await fetch(url, {
      method: init?.method ?? "GET",
      headers: { Authorization: `Bearer ${token}` },
      signal: ctrl.signal,
    });
  } catch (e) {
    throw new MetaError(e instanceof Error && e.name === "AbortError" ? "Meta didn't answer in time." : "Couldn't reach Meta.");
  } finally {
    clearTimeout(timer);
  }
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number; error_subcode?: number } };
  if (!res.ok || body.error)
    throw new MetaError(body.error?.message ?? `Meta returned ${res.status}`, body.error?.code, body.error?.error_subcode);
  return body as T;
}

// ── Access ───────────────────────────────────────────────────────────────────
/** Central, or a dealership's owner / manager. */
function requireSourceManager(s: CrmScope) {
  if (s.level === "central") return;
  if (s.level === "dealer" && canApproveDiscount(s) && s.dealerId) return;
  throw new HttpError(403, "Only the dealer owner / manager or the central team can manage lead sources.");
}

/** Pages this user may see / change. */
function pageWhere(s: CrmScope): Prisma.MetaLeadPageWhereInput {
  return s.level === "central" ? {} : { dealerId: s.dealerId ?? "__none__" };
}

async function ownPage(s: CrmScope, id: string) {
  requireSourceManager(s);
  const page = await prisma.metaLeadPage.findFirst({ where: { id, ...pageWhere(s) } });
  if (!page) throw new HttpError(404, "Page not found");
  return page;
}

/** Which owner a new connection gets: a dealer always its own; central picks (null = Seeka). */
async function ownerFor(s: CrmScope, dealerId: string | null | undefined) {
  if (s.level !== "central") return s.dealerId!;
  if (!dealerId) return null;
  const d = await prisma.dealer.findUnique({ where: { id: dealerId }, select: { id: true } });
  if (!d) throw new HttpError(422, "That dealership doesn't exist.");
  return d.id;
}

// ── Meta app (central) ───────────────────────────────────────────────────────
export async function getMetaApp(s: CrmScope) {
  requireSourceManager(s);
  const row = await prisma.metaLeadSettings.findUnique({ where: { scope: "central" } });
  // Dealers only need to know whether it's ready; the app details are central's.
  if (s.level !== "central") return { configured: !!row };
  return {
    configured: !!row,
    appId: row?.appId ?? "",
    hasSecret: !!row?.appSecretEnc,
    verifyToken: row?.verifyToken ?? null,
  };
}

export async function saveMetaApp(s: CrmScope, v: { appId: string; appSecret?: string | null; newVerifyToken?: boolean }) {
  if (s.level !== "central") throw new HttpError(403, "Only the central team sets up the Meta app.");
  const appId = v.appId.trim();
  if (!/^\d{5,25}$/.test(appId)) throw new HttpError(422, "The App ID is a number — copy it from Meta for Developers → your app → Settings → Basic.");
  const row = await prisma.metaLeadSettings.findUnique({ where: { scope: "central" } });
  const secret = v.appSecret?.trim();
  if (secret && !/^[a-f0-9]{32}$/i.test(secret)) throw new HttpError(422, "The App secret is 32 letters and numbers — copy it from Settings → Basic.");
  if (!row && !secret) throw new HttpError(422, "Enter the App secret.");
  const verifyToken = !row || v.newVerifyToken ? randomBytes(18).toString("base64url") : row.verifyToken;
  // Leaving the secret blank on an update keeps the saved one.
  if (row)
    await prisma.metaLeadSettings.update({
      where: { scope: "central" },
      data: { appId, verifyToken, updatedBy: s.userName, ...(secret ? { appSecretEnc: seal(secret) } : {}) },
    });
  else
    await prisma.metaLeadSettings.create({
      data: { scope: "central", appId, appSecretEnc: seal(secret!), verifyToken, updatedBy: s.userName },
    });
  await recordAudit(prisma, {
    entity: "MetaLeadSettings", entityId: "central", action: row ? "UPDATED" : "CREATED", actor: s.userName,
    detail: { appId, secretChanged: !!secret, verifyTokenChanged: verifyToken !== row?.verifyToken },
  });
  return getMetaApp(s);
}

// ── Pages ────────────────────────────────────────────────────────────────────
export type MetaPageView = {
  id: string; pageId: string; pageName: string; dealerId: string | null; owner: string;
  formIds: string[]; defaultModel: string | null; active: boolean;
  lastLeadAt: string | null; lastError: string | null; lastErrorAt: string | null;
  leads30d: number; failed: number; createdAt: string;
};

export async function listPages(s: CrmScope): Promise<MetaPageView[]> {
  requireSourceManager(s);
  const pages = await prisma.metaLeadPage.findMany({ where: pageWhere(s), orderBy: { createdAt: "asc" } });
  if (!pages.length) return [];
  const since = new Date(Date.now() - 30 * 86400_000);
  const ids = pages.map((p) => p.pageId);
  const [dealers, captured, failed] = await Promise.all([
    prisma.dealer.findMany({ where: { id: { in: pages.map((p) => p.dealerId).filter(Boolean) as string[] } }, select: { id: true, name: true } }),
    prisma.metaLeadEvent.groupBy({ by: ["pageId"], _count: true, where: { pageId: { in: ids }, status: "CAPTURED", receivedAt: { gte: since } } }),
    prisma.metaLeadEvent.groupBy({ by: ["pageId"], _count: true, where: { pageId: { in: ids }, status: "FAILED" } }),
  ]);
  const dn = new Map(dealers.map((d) => [d.id, d.name]));
  const cap = new Map(captured.map((r) => [r.pageId, r._count]));
  const bad = new Map(failed.map((r) => [r.pageId, r._count]));
  return pages.map((p) => ({
    id: p.id, pageId: p.pageId, pageName: p.pageName, dealerId: p.dealerId,
    owner: p.dealerId ? dn.get(p.dealerId) ?? "—" : "Seeka (central)",
    formIds: p.formIds, defaultModel: p.defaultModel, active: p.active,
    lastLeadAt: p.lastLeadAt?.toISOString() ?? null, lastError: p.lastError, lastErrorAt: p.lastErrorAt?.toISOString() ?? null,
    leads30d: cap.get(p.pageId) ?? 0, failed: bad.get(p.pageId) ?? 0, createdAt: p.createdAt.toISOString(),
  }));
}

/** Check the token really belongs to the page, then subscribe our app to its new leads. */
async function verifyAndSubscribe(pageId: string, token: string) {
  let page: { id: string; name: string };
  try {
    page = await graph<{ id: string; name: string }>(pageId, token, { params: { fields: "id,name" } });
  } catch (e) {
    throw new HttpError(422, `Meta didn't accept this page token: ${(e as Error).message}`);
  }
  if (page.id !== pageId) throw new HttpError(422, "This token is for a different page — use the Page access token of this page.");
  try {
    await graph(`${pageId}/subscribed_apps`, token, { method: "POST", params: { subscribed_fields: "leadgen" } });
  } catch (e) {
    throw new HttpError(422, `Couldn't subscribe to the page's leads: ${(e as Error).message} (the token needs the pages_manage_metadata and leads_retrieval permissions).`);
  }
  return page.name;
}

const cleanForms = (ids?: string[] | null) =>
  [...new Set((ids ?? []).map((f) => f.trim()).filter(Boolean))].map((f) => {
    if (!/^\d{5,25}$/.test(f)) throw new HttpError(422, `"${f}" isn't a lead form id (they are numbers).`);
    return f;
  });

export async function connectPage(
  s: CrmScope,
  v: { pageId: string; accessToken: string; dealerId?: string | null; formIds?: string[] | null; defaultModel?: string | null },
) {
  requireSourceManager(s);
  if (!(await prisma.metaLeadSettings.findUnique({ where: { scope: "central" }, select: { id: true } })))
    throw new HttpError(409, "The Seeka central team has to set up the Meta app first (CRM Settings → Lead sources).");
  const pageId = v.pageId.trim();
  if (!/^\d{5,25}$/.test(pageId)) throw new HttpError(422, "The Page ID is a number — find it on the page under About → Page transparency.");
  const token = v.accessToken.trim();
  if (token.length < 20) throw new HttpError(422, "Paste the page's access token.");
  const owner = await ownerFor(s, v.dealerId);
  const formIds = cleanForms(v.formIds);

  const taken = await prisma.metaLeadPage.findUnique({ where: { pageId } });
  if (taken) {
    const who = taken.dealerId
      ? (await prisma.dealer.findUnique({ where: { id: taken.dealerId }, select: { name: true } }))?.name ?? "another dealership"
      : "Seeka central";
    throw new HttpError(409, `This page is already connected (to ${who}). One page can feed only one owner — disconnect it there first.`);
  }
  const pageName = await verifyAndSubscribe(pageId, token);
  const row = await prisma.metaLeadPage.create({
    data: {
      pageId, pageName, dealerId: owner, accessTokenEnc: seal(token), formIds,
      defaultModel: v.defaultModel?.trim() || null, createdBy: s.userName,
    },
  });
  await recordAudit(prisma, {
    entity: "MetaLeadPage", entityId: row.id, entityLabel: pageName, action: "CONNECTED", actor: s.userName,
    detail: { pageId, dealerId: owner, forms: formIds.length || "all" },
  });
  return (await listPages(s)).find((p) => p.id === row.id)!;
}

export async function updatePage(
  s: CrmScope,
  id: string,
  v: { active?: boolean; formIds?: string[] | null; defaultModel?: string | null; accessToken?: string | null },
) {
  const page = await ownPage(s, id);
  const data: Prisma.MetaLeadPageUpdateInput = {};
  if (v.active !== undefined) data.active = v.active;
  if (v.formIds !== undefined) data.formIds = cleanForms(v.formIds);
  if (v.defaultModel !== undefined) data.defaultModel = v.defaultModel?.trim() || null;
  if (v.accessToken?.trim()) {
    data.pageName = await verifyAndSubscribe(page.pageId, v.accessToken.trim());
    data.accessTokenEnc = seal(v.accessToken.trim());
    data.lastError = null;
    data.lastErrorAt = null;
  }
  await prisma.metaLeadPage.update({ where: { id }, data });
  await recordAudit(prisma, {
    entity: "MetaLeadPage", entityId: id, entityLabel: page.pageName, action: "UPDATED", actor: s.userName,
    detail: { active: v.active, forms: v.formIds, tokenChanged: !!v.accessToken?.trim() },
  });
  // A fresh token: pick up whatever failed while the old one was broken.
  if (v.accessToken?.trim()) await retryPageFailures(page.pageId);
  return (await listPages(s)).find((p) => p.id === id)!;
}

export async function disconnectPage(s: CrmScope, id: string) {
  const page = await ownPage(s, id);
  // Best effort — the token may already be dead; our row goes either way.
  try {
    await graph(`${page.pageId}/subscribed_apps`, open(page.accessTokenEnc), { method: "DELETE" });
  } catch { /* ignore */ }
  await prisma.metaLeadPage.delete({ where: { id } });
  await recordAudit(prisma, { entity: "MetaLeadPage", entityId: id, entityLabel: page.pageName, action: "DISCONNECTED", actor: s.userName });
}

/** The page's lead forms (to pick which ones feed the CRM). */
export async function listForms(s: CrmScope, id: string) {
  const page = await ownPage(s, id);
  try {
    const r = await graph<{ data: { id: string; name: string; status: string }[] }>(
      `${page.pageId}/leadgen_forms`, open(page.accessTokenEnc), { params: { fields: "id,name,status", limit: "100" } },
    );
    return r.data.map((f) => ({ id: f.id, name: f.name, status: f.status }));
  } catch (e) {
    await markPageError(page.pageId, e);
    throw new HttpError(422, `Couldn't load the forms: ${(e as Error).message}`);
  }
}

async function markPageError(pageId: string, e: unknown) {
  if (!(e instanceof MetaError)) return;
  await prisma.metaLeadPage.updateMany({ where: { pageId }, data: { lastError: e.message.slice(0, 500), lastErrorAt: new Date() } });
}

// ── Webhook ──────────────────────────────────────────────────────────────────
/** Meta's one-time check when the callback URL is registered. Returns the challenge to echo, or null. */
export async function verifySubscription(mode: string | null, token: string | null, challenge: string | null) {
  if (mode !== "subscribe" || !token || !challenge) return null;
  const row = await prisma.metaLeadSettings.findUnique({ where: { scope: "central" }, select: { verifyToken: true } });
  if (!row) return null;
  const a = Buffer.from(token), b = Buffer.from(row.verifyToken);
  return a.length === b.length && timingSafeEqual(a, b) ? challenge : null;
}

/** True when the X-Hub-Signature-256 header is Meta's signature of exactly this body. */
export function validSignature(raw: string, header: string | null, appSecret: string) {
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(raw, "utf8").digest("hex");
  const got = header.slice(7);
  return got.length === expected.length && timingSafeEqual(Buffer.from(got, "hex"), Buffer.from(expected, "hex"));
}

type LeadgenChange = { leadgen_id?: string | number; page_id?: string | number; form_id?: string | number; ad_id?: string | number };

/** Handle one webhook delivery. Throws 401 on a bad signature (nothing is stored). */
export async function receiveWebhook(raw: string, signature: string | null) {
  const row = await prisma.metaLeadSettings.findUnique({ where: { scope: "central" } });
  if (!row) throw new HttpError(503, "Meta lead ads aren't set up.");
  if (!validSignature(raw, signature, open(row.appSecretEnc))) throw new HttpError(401, "Bad signature");

  let body: { object?: string; entry?: { changes?: { field?: string; value?: LeadgenChange }[] }[] };
  try {
    body = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "Not JSON");
  }
  if (body.object !== "page") return { received: 0, captured: 0 };
  const changes = (body.entry ?? [])
    .flatMap((e) => e.changes ?? [])
    .filter((c) => c.field === "leadgen" && c.value?.leadgen_id && c.value.page_id)
    .map((c) => c.value!);

  const ids = await recordEvents(
    changes.map((c) => ({ leadgenId: String(c.leadgen_id), pageId: String(c.page_id), formId: c.form_id ? String(c.form_id) : null, adId: c.ad_id ? String(c.ad_id) : null })),
  );
  let captured = 0;
  for (const id of ids) if ((await processEvent(id)) === "CAPTURED") captured++;
  return { received: changes.length, captured };
}

/** Store events once (unique Meta lead id); returns the ids still waiting to be processed. */
async function recordEvents(rows: { leadgenId: string; pageId: string; formId: string | null; adId: string | null }[]) {
  if (!rows.length) return [];
  await prisma.metaLeadEvent.createMany({ data: rows, skipDuplicates: true });
  const waiting = await prisma.metaLeadEvent.findMany({
    where: { leadgenId: { in: rows.map((r) => r.leadgenId) }, status: { in: ["RECEIVED", "FAILED"] }, attempts: { lt: MAX_ATTEMPTS } },
    select: { id: true },
  });
  return waiting.map((w) => w.id);
}

// ── Processing one lead ──────────────────────────────────────────────────────
type MetaLead = {
  id: string; created_time?: string; form_id?: string; platform?: string;
  ad_name?: string; campaign_name?: string;
  field_data?: { name: string; values?: string[] }[];
};

async function fetchLead(leadgenId: string, token: string): Promise<MetaLead> {
  try {
    return await graph<MetaLead>(leadgenId, token, {
      params: { fields: "id,created_time,form_id,platform,ad_name,campaign_name,field_data" },
    });
  } catch (e) {
    // Ad / campaign names need extra ad permissions — fall back to the lead itself.
    if (e instanceof MetaError && e.code === 100)
      return graph<MetaLead>(leadgenId, token, { params: { fields: "id,created_time,form_id,field_data" } });
    throw e;
  }
}

const norm = (k: string) => k.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const PICK: Record<string, string[]> = {
  fullName: ["full_name", "name"],
  firstName: ["first_name"],
  lastName: ["last_name"],
  phone: ["phone_number", "phone", "mobile", "mobile_number", "whatsapp_number", "contact_number"],
  email: ["email", "email_address", "work_email"],
  city: ["city"],
  state: ["state", "province"],
  pin: ["zip_code", "zip", "post_code", "postal_code", "pincode", "pin_code", "pin"],
};

/** Meta's form answers → our lead fields; questions we don't map go into the message. */
export function mapMetaLead(l: MetaLead, page: { defaultModel: string | null }) {
  const answers = new Map<string, string>();
  for (const f of l.field_data ?? []) {
    const v = (f.values ?? []).map((x) => String(x).trim()).filter(Boolean).join(", ");
    if (v) answers.set(norm(f.name), v);
  }
  const used = new Set<string>();
  const take = (keys: string[]) => {
    for (const k of keys) if (answers.has(k)) { used.add(k); return answers.get(k)!; }
    return null;
  };
  const fullName = take(PICK.fullName);
  const first = take(PICK.firstName), last = take(PICK.lastName);
  const name = fullName ?? ([first, last].filter(Boolean).join(" ") || null);
  const phone = take(PICK.phone);
  const email = take(PICK.email);
  const city = take(PICK.city);
  const state = take(PICK.state);
  const pinRaw = take(PICK.pin);
  const pin = pinRaw?.replace(/\D/g, "").slice(0, 6) || null;
  // A custom question about the model / vehicle answers "which model".
  let model: string | null = null;
  for (const [k, v] of answers) if (!used.has(k) && /model|vehicle|scooter|bike/.test(k)) { model = v; used.add(k); break; }
  let consent = false;
  for (const [k, v] of answers)
    if (!used.has(k) && /consent|agree|updates|whatsapp_opt/.test(k)) { consent = /^(yes|true|1|i agree|agree)/i.test(v); used.add(k); }
  const extra = [...answers].filter(([k]) => !used.has(k)).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`);
  const instagram = l.platform === "ig";
  return {
    name, phone,
    values: {
      name: name ?? "Meta lead",
      mobile: phone ?? "",
      email, city, state, pinCode: pin,
      source: instagram ? "Instagram Ads" : "Facebook Ads",
      sourceCategory: "Meta Lead Ads",
      campaign: l.campaign_name ?? null,
      utmSource: instagram ? "instagram" : "facebook",
      utmMedium: "paid_social",
      utmCampaign: l.campaign_name ?? null,
      interestedModel: model ?? page.defaultModel,
      consent,
      message: [l.ad_name ? `Ad: ${l.ad_name}` : null, ...extra].filter(Boolean).join("\n") || null,
    },
  };
}

type Outcome = "CAPTURED" | "SKIPPED" | "FAILED" | "BUSY";

/** Process one stored event. Never throws — the outcome lands on the event. */
export async function processEvent(eventId: string): Promise<Outcome> {
  // Claim it, so two workers (webhook + retry) can't both create the lead.
  const staleBefore = new Date(Date.now() - STALE_CLAIM_MS);
  const claimed = await prisma.metaLeadEvent.updateMany({
    where: {
      id: eventId, attempts: { lt: MAX_ATTEMPTS },
      OR: [{ status: { in: ["RECEIVED", "FAILED"] } }, { status: "PROCESSING", processedAt: { lt: staleBefore } }],
    },
    data: { status: "PROCESSING", attempts: { increment: 1 }, processedAt: new Date() },
  });
  if (!claimed.count) return "BUSY";
  const ev = await prisma.metaLeadEvent.findUniqueOrThrow({ where: { id: eventId } });
  const done = (status: Exclude<Outcome, "BUSY">, reason: string | null, leadId: string | null = null) =>
    prisma.metaLeadEvent
      .update({ where: { id: eventId }, data: { status, reason: reason?.slice(0, 500) ?? null, leadId, processedAt: new Date() } })
      .then(() => status);

  const page = await prisma.metaLeadPage.findUnique({ where: { pageId: ev.pageId } });
  if (!page) return done("SKIPPED", "This Facebook page isn't connected in the CRM.");
  if (!page.active) return done("SKIPPED", "The page is paused in the CRM.");
  if (page.formIds.length && ev.formId && !page.formIds.includes(ev.formId))
    return done("SKIPPED", "Lead form not selected for this page.");

  let meta: MetaLead;
  try {
    meta = await fetchLead(ev.leadgenId, open(page.accessTokenEnc));
  } catch (e) {
    await markPageError(page.pageId, e);
    const msg = e instanceof MetaError && e.tokenProblem
      ? `Page token no longer works — reconnect the page. (${(e as Error).message})`
      : `Couldn't fetch the lead from Meta: ${(e as Error).message}`;
    const out = await done("FAILED", msg);
    if (e instanceof MetaError && e.tokenProblem && ev.attempts === 1) await alertOwner(page, msg);
    return out;
  }
  // The form id is known for sure once fetched (the webhook may omit it).
  if (page.formIds.length && meta.form_id && !page.formIds.includes(meta.form_id))
    return done("SKIPPED", "Lead form not selected for this page.");

  const m = mapMetaLead(meta, page);
  if (!m.phone) return done("SKIPPED", "The form has no phone number, so it can't become a lead. Add a phone question to the form.");
  try {
    const r = await captureLead(
      { ...m.values, externalRef: `meta:${ev.leadgenId}` },
      { scope: null, createdBy: `Meta · ${page.pageName}`, ownerDealerId: page.dealerId, channel: "META" },
    );
    await prisma.metaLeadPage.update({ where: { id: page.id }, data: { lastLeadAt: new Date(), lastError: null, lastErrorAt: null } });
    return done("CAPTURED", null, r.id);
  } catch (e) {
    // A 4xx is about the lead itself (e.g. a bad phone number) — retrying won't help.
    if (e instanceof HttpError && e.status < 500) return done("SKIPPED", e.message);
    return done("FAILED", `Couldn't save the lead: ${(e as Error).message}`);
  }
}

async function alertOwner(page: { id: string; dealerId: string | null; pageName: string }, message: string) {
  await notify({
    event: "MetaPageNeedsAttention", entityType: undefined, severity: "WARNING",
    ...(page.dealerId ? { dealerId: page.dealerId, central: true } : {}),
    message: `Facebook page “${page.pageName}”: ${message}`,
  });
}

// ── Retry / catch-up ─────────────────────────────────────────────────────────
async function retryPageFailures(pageId: string) {
  const rows = await prisma.metaLeadEvent.findMany({
    where: { pageId, status: "FAILED", attempts: { lt: MAX_ATTEMPTS } }, select: { id: true }, take: 200,
  });
  for (const r of rows) await processEvent(r.id);
}

/** Scheduler: retry recent failures and abandoned claims. */
export async function retryFailedMetaLeads() {
  const since = new Date(Date.now() - 7 * 86400_000);
  const staleBefore = new Date(Date.now() - STALE_CLAIM_MS);
  const rows = await prisma.metaLeadEvent.findMany({
    where: {
      receivedAt: { gte: since }, attempts: { lt: MAX_ATTEMPTS },
      OR: [{ status: "FAILED" }, { status: "RECEIVED" }, { status: "PROCESSING", processedAt: { lt: staleBefore } }],
    },
    select: { id: true }, take: 200, orderBy: { receivedAt: "asc" },
  });
  let captured = 0;
  for (const r of rows) if ((await processEvent(r.id)) === "CAPTURED") captured++;
  return { tried: rows.length, captured };
}

export async function retryEvent(s: CrmScope, eventId: string) {
  requireSourceManager(s);
  const ev = await prisma.metaLeadEvent.findUnique({ where: { id: eventId } });
  if (!ev) throw new HttpError(404, "Not found");
  await ownPageByPageId(s, ev.pageId);
  if (ev.status === "CAPTURED") throw new HttpError(409, "This lead is already in the CRM.");
  // A manual retry gets a fresh set of attempts.
  await prisma.metaLeadEvent.update({ where: { id: eventId }, data: { attempts: 0, status: "FAILED" } });
  return processEvent(eventId);
}

async function ownPageByPageId(s: CrmScope, pageId: string) {
  const page = await prisma.metaLeadPage.findFirst({ where: { pageId, ...pageWhere(s) } });
  if (!page) throw new HttpError(404, "Not found");
  return page;
}

/** Pull the page's recent leads straight from Meta (covers webhook downtime). */
export async function syncPage(s: CrmScope, id: string, days = 7) {
  const page = await ownPage(s, id);
  const token = open(page.accessTokenEnc);
  const since = Math.floor((Date.now() - Math.min(Math.max(days, 1), 90) * 86400_000) / 1000);
  let forms = page.formIds;
  try {
    if (!forms.length)
      forms = (await graph<{ data: { id: string }[] }>(`${page.pageId}/leadgen_forms`, token, { params: { fields: "id", limit: "100" } })).data.map((f) => f.id);
    const rows: { leadgenId: string; pageId: string; formId: string | null; adId: string | null }[] = [];
    for (const formId of forms) {
      let after: string | undefined;
      for (let pageNo = 0; pageNo < 10; pageNo++) {
        const r = await graph<{ data: { id: string }[]; paging?: { cursors?: { after?: string }; next?: string } }>(
          `${formId}/leads`, token,
          {
            params: {
              fields: "id", limit: "100",
              filtering: JSON.stringify([{ field: "time_created", operator: "GREATER_THAN", value: since }]),
              ...(after ? { after } : {}),
            },
          },
        );
        rows.push(...r.data.map((l) => ({ leadgenId: l.id, pageId: page.pageId, formId, adId: null })));
        after = r.paging?.next ? r.paging.cursors?.after : undefined;
        if (!after) break;
      }
    }
    const existing = new Set(
      (await prisma.metaLeadEvent.findMany({ where: { leadgenId: { in: rows.map((r) => r.leadgenId) } }, select: { leadgenId: true } })).map((e) => e.leadgenId),
    );
    const ids = await recordEvents(rows);
    let captured = 0;
    for (const evId of ids) if ((await processEvent(evId)) === "CAPTURED") captured++;
    return { found: rows.length, alreadyHad: existing.size, captured };
  } catch (e) {
    await markPageError(page.pageId, e);
    throw new HttpError(422, `Couldn't fetch leads from Meta: ${(e as Error).message}`);
  }
}

export async function listEvents(s: CrmScope, f: { status?: string; pageId?: string }) {
  requireSourceManager(s);
  const pages = await prisma.metaLeadPage.findMany({ where: pageWhere(s), select: { pageId: true, pageName: true } });
  const names = new Map(pages.map((p) => [p.pageId, p.pageName]));
  // Central also sees events for pages no one has connected (to spot a missing connection).
  const pageFilter = s.level === "central" ? (f.pageId ? { pageId: f.pageId } : {}) : { pageId: { in: f.pageId && names.has(f.pageId) ? [f.pageId] : [...names.keys()] } };
  const rows = await prisma.metaLeadEvent.findMany({
    where: { ...pageFilter, ...(f.status ? { status: f.status } : {}) },
    orderBy: { receivedAt: "desc" }, take: 100,
  });
  const leads = await prisma.lead.findMany({ where: { id: { in: rows.map((r) => r.leadId).filter(Boolean) as string[] } }, select: { id: true, name: true } });
  const ln = new Map(leads.map((l) => [l.id, l.name]));
  return rows.map((r) => ({
    id: r.id, leadgenId: r.leadgenId, pageId: r.pageId, page: names.get(r.pageId) ?? `Page ${r.pageId}`,
    formId: r.formId, status: r.status, reason: r.reason, attempts: r.attempts,
    leadId: r.leadId, lead: r.leadId ? ln.get(r.leadId) ?? null : null,
    receivedAt: r.receivedAt.toISOString(),
  }));
}

// ── "Where leads come from" ──────────────────────────────────────────────────
export async function leadSourceSummary(s: CrmScope, days = 30) {
  const since = new Date(Date.now() - days * 86400_000);
  const where = { AND: [leadWhere(s) as Prisma.LeadWhereInput, { createdAt: { gte: since } }] };
  const [byChannel, bySource] = await Promise.all([
    prisma.lead.groupBy({ by: ["origin", "channel"], _count: true, where }),
    prisma.lead.groupBy({ by: ["source"], _count: true, where, orderBy: { _count: { source: "desc" } }, take: 12 }),
  ]);
  return {
    days,
    total: byChannel.reduce((t, r) => t + r._count, 0),
    byChannel: byChannel.map((r) => ({ origin: r.origin, channel: r.channel, count: r._count })),
    bySource: bySource.map((r) => ({ source: r.source, count: r._count })),
  };
}
