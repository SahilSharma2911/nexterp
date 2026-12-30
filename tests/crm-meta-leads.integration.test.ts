import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  connectPage, disconnectPage, leadSourceSummary, listEvents, listPages, mapMetaLead, processEvent,
  receiveWebhook, retryEvent, retryFailedMetaLeads, saveMetaApp, syncPage, updatePage, verifySubscription,
} from "@/lib/services/meta-leads";
import { captureLead } from "@/lib/services/crm-leads";
import { createApiKey, listApiKeys, verifyApiKey } from "@/lib/services/crm-public";
import { resetDb } from "./helpers";
import { lead, network } from "./crm-fixtures";

// Meta Lead Ads → CRM leads, against a fake Graph API (nothing reaches Meta).

const SECRET = "0123456789abcdef0123456789abcdef";
const CENTRAL_PAGE = "1000000001";
const DEALER_PAGE = "2000000002";
const TOKEN = "EAAB-page-token-xxxxxxxxxxxxxxxx";

type FakeLead = { id: string; form_id: string; platform?: string; campaign_name?: string; ad_name?: string; field_data: { name: string; values: string[] }[] };
const fake = {
  leads: new Map<string, FakeLead>(),
  pages: new Map<string, string>([[CENTRAL_PAGE, "Seeka India"], [DEALER_PAGE, "Pune EV Motors"]]),
  forms: new Map<string, string[]>([["555001", []], ["555002", []]]),
  tokenDead: false,
  calls: [] as string[],
};

function meta(id: string, over: Partial<FakeLead> = {}, phone = "+91 98765 43210"): FakeLead {
  const l: FakeLead = {
    id, form_id: "555001", platform: "fb", campaign_name: "Diwali EV", ad_name: "City reel",
    field_data: [
      { name: "full_name", values: ["Ravi Kumar"] },
      ...(phone ? [{ name: "phone_number", values: [phone] }] : []),
      { name: "email", values: ["ravi@x.in"] },
      { name: "zip_code", values: ["411001"] },
      { name: "which_model_are_you_interested_in?", values: ["City"] },
      { name: "when_do_you_plan_to_buy?", values: ["This month"] },
    ],
    ...over,
  };
  fake.leads.set(id, l);
  fake.forms.get(l.form_id)?.push(id);
  return l;
}

function graphFetch(input: string | URL | Request, init?: RequestInit) {
  const url = new URL(String(input instanceof Request ? input.url : input));
  const path = url.pathname.replace(/^\/v[\d.]+\//, "");
  const method = init?.method ?? "GET";
  fake.calls.push(`${method} ${path}`);
  const json = (b: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } }));
  if (fake.tokenDead) return json({ error: { message: "Error validating access token: Session has expired", code: 190 } }, 400);
  const [a, b] = path.split("/");
  if (b === "subscribed_apps") return json({ success: true });
  if (b === "leadgen_forms") return json({ data: [...fake.forms.keys()].map((id) => ({ id, name: `Form ${id}`, status: "ACTIVE" })) });
  if (b === "leads") return json({ data: (fake.forms.get(a) ?? []).map((id) => ({ id })) });
  if (fake.pages.has(a)) return json({ id: a, name: fake.pages.get(a) });
  if (fake.leads.has(a)) return json(fake.leads.get(a));
  return json({ error: { message: "Unsupported get request", code: 100 } }, 400);
}

function hook(changes: { leadgen_id: string; page_id: string; form_id?: string }[], secret = SECRET) {
  const raw = JSON.stringify({ object: "page", entry: [{ id: "x", time: 1, changes: changes.map((v) => ({ field: "leadgen", value: v })) }] });
  const sig = "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
  return receiveWebhook(raw, sig);
}

async function setup() {
  const net = await network();
  await saveMetaApp(net.s.central, { appId: "123456789012", appSecret: SECRET });
  return net;
}

beforeEach(async () => {
  await resetDb();
  fake.leads.clear();
  fake.forms = new Map([["555001", []], ["555002", []]]);
  fake.tokenDead = false;
  fake.calls = [];
  vi.stubGlobal("fetch", vi.fn(graphFetch));
});
afterEach(() => vi.unstubAllGlobals());

describe("Meta app setup", () => {
  it("central only, validates the ids, and answers Meta's URL check with the right token only", async () => {
    const net = await network();
    await expect(saveMetaApp(net.s.ownerA, { appId: "123456789012", appSecret: SECRET })).rejects.toMatchObject({ status: 403 });
    await expect(saveMetaApp(net.s.central, { appId: "abc", appSecret: SECRET })).rejects.toMatchObject({ status: 422 });
    await expect(saveMetaApp(net.s.central, { appId: "123456789012" })).rejects.toMatchObject({ status: 422 }); // first save needs the secret
    const app = await saveMetaApp(net.s.central, { appId: "123456789012", appSecret: SECRET });
    expect(app).toMatchObject({ configured: true, hasSecret: true });
    const token = (app as { verifyToken: string }).verifyToken;
    expect(await verifySubscription("subscribe", token, "abc123")).toBe("abc123");
    expect(await verifySubscription("subscribe", "wrong", "abc123")).toBeNull();
    // Re-saving without a secret keeps the old one; the token only changes on request.
    const again = await saveMetaApp(net.s.central, { appId: "123456789012" });
    expect((again as { verifyToken: string }).verifyToken).toBe(token);
    const rotated = await saveMetaApp(net.s.central, { appId: "123456789012", newVerifyToken: true });
    expect((rotated as { verifyToken: string }).verifyToken).not.toBe(token);
    // A dealer only learns whether it's ready.
    expect(await (await import("@/lib/services/meta-leads")).getMetaApp(net.s.ownerA)).toEqual({ configured: true });
  });
});

describe("Connecting pages", () => {
  it("needs the Meta app first; checks the token belongs to the page; one page = one owner", async () => {
    const net = await network();
    await expect(connectPage(net.s.central, { pageId: CENTRAL_PAGE, accessToken: TOKEN })).rejects.toMatchObject({ status: 409 });
    await saveMetaApp(net.s.central, { appId: "123456789012", appSecret: SECRET });
    await expect(connectPage(net.s.central, { pageId: "9999999999", accessToken: TOKEN })).rejects.toMatchObject({ status: 422 });
    const p = await connectPage(net.s.central, { pageId: CENTRAL_PAGE, accessToken: TOKEN });
    expect(p).toMatchObject({ pageName: "Seeka India", owner: "Seeka (central)" });
    expect(fake.calls).toContain(`POST ${CENTRAL_PAGE}/subscribed_apps`);
    // The same page can't be connected again — by anyone.
    await expect(connectPage(net.s.ownerA, { pageId: CENTRAL_PAGE, accessToken: TOKEN })).rejects.toMatchObject({ status: 409 });
    // The token is never stored in the clear.
    const row = await prisma.metaLeadPage.findUniqueOrThrow({ where: { pageId: CENTRAL_PAGE } });
    expect(row.accessTokenEnc).not.toContain(TOKEN);
  });

  it("a dealer connects only for itself and sees only its own pages; a sales exec can't", async () => {
    const net = await setup();
    await connectPage(net.s.central, { pageId: CENTRAL_PAGE, accessToken: TOKEN });
    // Even if a dealer names another dealership, the page is theirs.
    const own = await connectPage(net.s.ownerA, { pageId: DEALER_PAGE, accessToken: TOKEN, dealerId: net.dealerB.id });
    expect(own.dealerId).toBe(net.dealerA.id);
    expect((await listPages(net.s.ownerA)).map((p) => p.pageId)).toEqual([DEALER_PAGE]);
    expect(await listPages(net.s.ownerB)).toEqual([]);
    expect(await listPages(net.s.central)).toHaveLength(2);
    await expect(listPages(net.s.execA)).rejects.toMatchObject({ status: 403 });
    await expect(disconnectPage(net.s.ownerB, own.id)).rejects.toMatchObject({ status: 404 });
    // Central can connect a page on a dealership's behalf.
    await disconnectPage(net.s.ownerA, own.id);
    const forB = await connectPage(net.s.central, { pageId: DEALER_PAGE, accessToken: TOKEN, dealerId: net.dealerB.id });
    expect(forB.owner).toBe(net.dealerB.name);
  });
});

describe("Leads arriving from Meta", () => {
  it("rejects an unsigned / wrongly signed webhook and stores nothing", async () => {
    const net = await setup();
    await connectPage(net.s.central, { pageId: CENTRAL_PAGE, accessToken: TOKEN });
    meta("L1");
    await expect(hook([{ leadgen_id: "L1", page_id: CENTRAL_PAGE }], "f".repeat(32))).rejects.toMatchObject({ status: 401 });
    await expect(receiveWebhook("{}", null)).rejects.toMatchObject({ status: 401 });
    expect(await prisma.metaLeadEvent.count()).toBe(0);
  });

  it("a Seeka page's lead is captured, mapped and routed by PIN; a re-sent webhook makes no duplicate", async () => {
    const net = await setup();
    await connectPage(net.s.central, { pageId: CENTRAL_PAGE, accessToken: TOKEN });
    meta("L1");
    expect(await hook([{ leadgen_id: "L1", page_id: CENTRAL_PAGE, form_id: "555001" }])).toEqual({ received: 1, captured: 1 });
    await hook([{ leadgen_id: "L1", page_id: CENTRAL_PAGE, form_id: "555001" }]); // Meta retries
    const leads = await prisma.lead.findMany({ include: { customer: true } });
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({
      source: "Facebook Ads", channel: "META", origin: "CENTRAL", dealerId: net.dealerA.id,
      interestedModel: "City", campaign: "Diwali EV", externalRef: "meta:L1", utmSource: "facebook",
    });
    expect(leads[0].customer).toMatchObject({ mobile: "9876543210", email: "ravi@x.in", pinCode: "411001", consent: false });
    expect(leads[0].message).toContain("Ad: City reel");
    expect(leads[0].message).toContain("when do you plan to buy: This month");
    expect((await prisma.metaLeadEvent.findUniqueOrThrow({ where: { leadgenId: "L1" } })).status).toBe("CAPTURED");
  });

  it("a dealer's page lead goes straight to that dealership (and its auto-assign)", async () => {
    const net = await setup();
    await prisma.dealer.update({ where: { id: net.dealerB.id }, data: { leadAssignMode: "AUTO" } });
    const exec = await prisma.user.create({ data: { email: "eb@t.l", name: "Exec B", passwordHash: "x", role: "DEALER", dealerId: net.dealerB.id, crmRole: "SALES_EXECUTIVE" } });
    await connectPage(net.s.ownerB, { pageId: DEALER_PAGE, accessToken: TOKEN });
    meta("L2", { platform: "ig" });
    await hook([{ leadgen_id: "L2", page_id: DEALER_PAGE }]);
    const l = await prisma.lead.findFirstOrThrow();
    expect(l).toMatchObject({ dealerId: net.dealerB.id, origin: "DEALER", acceptanceStatus: "ACCEPTED", source: "Instagram Ads", salespersonId: exec.id });
  });

  it("skips (with the reason) unknown pages, paused pages, unselected forms and forms without a phone", async () => {
    const net = await setup();
    const p = await connectPage(net.s.central, { pageId: CENTRAL_PAGE, accessToken: TOKEN, formIds: ["555001"] });
    meta("L3"); meta("L4", { form_id: "555002" }); meta("L5", {}, ""); meta("L6");
    await hook([
      { leadgen_id: "L3", page_id: "7777777777" },
      { leadgen_id: "L4", page_id: CENTRAL_PAGE },
      { leadgen_id: "L5", page_id: CENTRAL_PAGE },
    ]);
    await updatePage(net.s.central, p.id, { active: false });
    await hook([{ leadgen_id: "L6", page_id: CENTRAL_PAGE }]);
    const ev = Object.fromEntries((await prisma.metaLeadEvent.findMany()).map((e) => [e.leadgenId, e]));
    expect(ev.L3).toMatchObject({ status: "SKIPPED", reason: expect.stringContaining("isn't connected") });
    expect(ev.L4).toMatchObject({ status: "SKIPPED", reason: expect.stringContaining("form not selected") });
    expect(ev.L5).toMatchObject({ status: "SKIPPED", reason: expect.stringContaining("no phone") });
    expect(ev.L6).toMatchObject({ status: "SKIPPED", reason: expect.stringContaining("paused") });
    expect(await prisma.lead.count()).toBe(0);
    // Central sees the unconnected page's event too (to spot a missing connection).
    expect((await listEvents(net.s.central, {})).some((e) => e.pageId === "7777777777")).toBe(true);
    expect(await listEvents(net.s.ownerA, {})).toEqual([]);
  });

  it("an expired token fails the lead, flags the page and alerts; a new token picks the lead up", async () => {
    const net = await setup();
    const p = await connectPage(net.s.central, { pageId: CENTRAL_PAGE, accessToken: TOKEN });
    meta("L7");
    fake.tokenDead = true;
    expect(await hook([{ leadgen_id: "L7", page_id: CENTRAL_PAGE }])).toEqual({ received: 1, captured: 0 });
    const ev = await prisma.metaLeadEvent.findUniqueOrThrow({ where: { leadgenId: "L7" } });
    expect(ev).toMatchObject({ status: "FAILED", reason: expect.stringContaining("reconnect") });
    expect((await listPages(net.s.central))[0].lastError).toContain("expired");
    expect(await prisma.notification.count({ where: { event: "MetaPageNeedsAttention" } })).toBeGreaterThan(0);
    // Paste a fresh token → it is checked, saved, and the failed lead comes in.
    fake.tokenDead = false;
    await updatePage(net.s.central, p.id, { accessToken: TOKEN + "new" });
    expect((await prisma.metaLeadEvent.findUniqueOrThrow({ where: { leadgenId: "L7" } })).status).toBe("CAPTURED");
    expect((await listPages(net.s.central))[0].lastError).toBeNull();
  });

  it("the scheduler retries failures, gives up after 5 tries, and a manual retry starts afresh", async () => {
    const net = await setup();
    await connectPage(net.s.central, { pageId: CENTRAL_PAGE, accessToken: TOKEN });
    meta("L8");
    fake.tokenDead = true;
    await hook([{ leadgen_id: "L8", page_id: CENTRAL_PAGE }]);
    for (let i = 0; i < 6; i++) await retryFailedMetaLeads();
    expect((await prisma.metaLeadEvent.findUniqueOrThrow({ where: { leadgenId: "L8" } })).attempts).toBe(5);
    fake.tokenDead = false;
    expect(await retryFailedMetaLeads()).toEqual({ tried: 0, captured: 0 }); // out of tries
    const id = (await prisma.metaLeadEvent.findUniqueOrThrow({ where: { leadgenId: "L8" } })).id;
    expect(await retryEvent(net.s.central, id)).toBe("CAPTURED");
    await expect(retryEvent(net.s.central, id)).rejects.toMatchObject({ status: 409 });
  });

  it("two workers on the same lead create it once", async () => {
    const net = await setup();
    await connectPage(net.s.central, { pageId: CENTRAL_PAGE, accessToken: TOKEN });
    meta("L9");
    await prisma.metaLeadEvent.create({ data: { leadgenId: "L9", pageId: CENTRAL_PAGE } });
    const id = (await prisma.metaLeadEvent.findUniqueOrThrow({ where: { leadgenId: "L9" } })).id;
    const outcomes = await Promise.all([processEvent(id), processEvent(id), processEvent(id)]);
    expect(outcomes.filter((o) => o === "CAPTURED")).toHaveLength(1);
    expect(await prisma.lead.count()).toBe(1);
  });

  it("'Fetch missed leads' pulls leads the webhook never delivered, without duplicating", async () => {
    const net = await setup();
    const p = await connectPage(net.s.central, { pageId: CENTRAL_PAGE, accessToken: TOKEN });
    meta("M1"); meta("M2", {}, "9123456780");
    await hook([{ leadgen_id: "M1", page_id: CENTRAL_PAGE }]); // only one arrived live
    const r = await syncPage(net.s.central, p.id, 7);
    expect(r).toEqual({ found: 2, alreadyHad: 1, captured: 1 });
    expect(await prisma.lead.count()).toBe(2);
    await syncPage(net.s.central, p.id, 7);
    expect(await prisma.lead.count()).toBe(2);
  });
});

describe("Form-answer mapping", () => {
  it("handles first/last name, other phone keys, pincode noise, consent and a default model", () => {
    const m = mapMetaLead(
      {
        id: "x", platform: "ig",
        field_data: [
          { name: "First Name", values: ["Asha"] }, { name: "Last Name", values: ["Rao"] },
          { name: "WhatsApp Number", values: ["98200 11122"] }, { name: "Post Code", values: ["PIN 560 001"] },
          { name: "I agree to get updates on WhatsApp", values: ["Yes"] },
        ],
      },
      { defaultModel: "Pro" },
    );
    expect(m.values).toMatchObject({ name: "Asha Rao", mobile: "98200 11122", pinCode: "560001", interestedModel: "Pro", consent: true, source: "Instagram Ads" });
  });
});

describe("Website keys per dealership + the source summary", () => {
  it("a dealer's key captures to that dealer; keys and the summary stay in scope", async () => {
    const net = await network();
    const k = await createApiKey(net.s.ownerB, { name: "Pune site", source: "Website", dealerId: net.dealerA.id });
    const row = await verifyApiKey(k.key);
    expect(row.dealerId).toBe(net.dealerB.id); // a dealer can't make a key for someone else
    await captureLead(lead({ mobile: "9000000001" }), { scope: null, createdBy: "API", ownerDealerId: row.dealerId, channel: "WEBSITE" });
    await captureLead(lead({ mobile: "9000000002" }), { scope: null, createdBy: "API", channel: "WEBSITE" });
    expect(await listApiKeys(net.s.ownerA)).toEqual([]);
    expect((await listApiKeys(net.s.central))[0].owner).toBe(net.dealerB.name);
    await expect(createApiKey(net.s.execA, { name: "x", source: "Website" })).rejects.toMatchObject({ status: 403 });

    const all = await leadSourceSummary(net.s.central);
    expect(all.total).toBe(2);
    expect(all.byChannel).toEqual(expect.arrayContaining([
      { origin: "DEALER", channel: "WEBSITE", count: 1 },
      { origin: "CENTRAL", channel: "WEBSITE", count: 1 },
    ]));
    expect((await leadSourceSummary(net.s.ownerB)).total).toBe(1);
  });
});
