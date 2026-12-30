import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { open } from "@/lib/secret-box";
import { captureLead } from "@/lib/services/crm-leads";
import { notifyCustomer } from "@/lib/services/crm-comms";
import { getWhatsAppSettings, saveWhatsAppSettings, suggestedTemplate, templateParams, testWhatsApp, waNumber } from "@/lib/services/whatsapp";
import { resetDb } from "./helpers";
import { lead, network } from "./crm-fixtures";

// Automatic customer messages on WhatsApp: central sets up the business number
// and an approved template per event; each event then goes out on WhatsApp
// (as well as email), logged, only with the customer's consent.

const ctx = { scope: null, createdBy: "tester" };
const settings = { phoneNumberId: "123456789012345", accessToken: "EAAG-secret-token", displayNumber: "+91 90000 00000", language: "en", active: true };

describe("WhatsApp templates (pure)", () => {
  it("numbers the variables and never sends an empty one", () => {
    expect(suggestedTemplate("BOOKING_CONFIRMED")).toBe("Hi {{1}}, your Seeka {{2}} booking {{3}} is confirmed. We'll keep you posted on delivery.");
    expect(suggestedTemplate("TEST_DRIVE_CONFIRMED")).toContain("for {{3}} at {{4}}.");
    expect(templateParams("TEST_DRIVE_CONFIRMED", { name: "Ravi", model: "City", when: "27 Dec, 11:00 am", dealer: "" })).toEqual(["Ravi", "City", "27 Dec, 11:00 am", "Seeka"]);
    expect(templateParams("COMPLAINT_RESOLVED", { name: "Ravi", ref: "TKT-1", resolution: "Charger\nreplaced" })).toEqual(["Ravi", "TKT-1", "Charger replaced"]);
    expect(waNumber("98765 43210")).toBe("919876543210");
    expect(waNumber("+91 98765 43210")).toBe("919876543210");
    expect(waNumber("12345")).toBeNull();
  });
});

describe("CRM — WhatsApp settings and automatic messages", () => {
  beforeEach(resetDb);
  afterEach(() => vi.unstubAllGlobals());

  it("only central sets it up; the token is encrypted and never returned; template names are checked", async () => {
    const net = await network();
    await expect(getWhatsAppSettings(net.s.ownerA)).rejects.toThrow(/central team/);
    await expect(saveWhatsAppSettings(net.s.central, { ...settings, phoneNumberId: "+91 90000", templates: {} })).rejects.toThrow(/Phone number ID/);
    await expect(saveWhatsAppSettings(net.s.central, { ...settings, templates: { BOOKING_CONFIRMED: "Booking Confirmed!" } })).rejects.toThrow(/lowercase/);
    await expect(saveWhatsAppSettings(net.s.central, { ...settings, accessToken: "", templates: {} })).rejects.toThrow(/access token/);

    const v = await saveWhatsAppSettings(net.s.central, { ...settings, templates: { BOOKING_CONFIRMED: "booking_confirmed", NOT_AN_EVENT: "x" } });
    expect(v).toMatchObject({ configured: true, hasToken: true, templates: { BOOKING_CONFIRMED: "booking_confirmed" } });
    expect(JSON.stringify(v)).not.toContain("EAAG-secret-token");
    const row = await prisma.whatsAppSettings.findUniqueOrThrow({ where: { scope: "central" } });
    expect(row.accessTokenEnc).not.toContain("EAAG");
    expect(open(row.accessTokenEnc)).toBe("EAAG-secret-token");
    // a blank token keeps the saved one
    await saveWhatsAppSettings(net.s.central, { ...settings, accessToken: "", templates: {} });
    expect(open((await prisma.whatsAppSettings.findUniqueOrThrow({ where: { scope: "central" } })).accessTokenEnc)).toBe("EAAG-secret-token");
  });

  it("sends the approved template with numbered variables, logs it once, and respects consent", async () => {
    const net = await network();
    await saveWhatsAppSettings(net.s.central, { ...settings, templates: { BOOKING_CONFIRMED: "booking_confirmed" } });
    const calls: { url: string; body: Record<string, unknown>; auth: string }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)), auth: (init.headers as Record<string, string>).Authorization });
      return new Response(JSON.stringify({ messages: [{ id: "wamid.1" }] }), { status: 200 });
    }));

    const r = await captureLead(lead({ name: "Ravi Kumar", mobile: "9000000011", consent: true }), ctx);
    const { customerId } = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
    await notifyCustomer("BOOKING_CONFIRMED", { customerId, leadId: r.id, dedupeKey: "b1", data: { model: "City", ref: "BKG-2026-00001" } });
    await notifyCustomer("BOOKING_CONFIRMED", { customerId, leadId: r.id, dedupeKey: "b1", data: { model: "City", ref: "BKG-2026-00001" } }); // same event again

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://graph.facebook.com/v21.0/123456789012345/messages");
    expect(calls[0].auth).toBe("Bearer EAAG-secret-token");
    expect(calls[0].body).toMatchObject({
      to: "919000000011", type: "template",
      template: { name: "booking_confirmed", language: { code: "en" }, components: [{ type: "body", parameters: [{ text: "Ravi Kumar" }, { text: "City" }, { text: "BKG-2026-00001" }] }] },
    });
    const log = await prisma.communicationLog.findFirstOrThrow({ where: { channel: "WHATSAPP" } });
    expect(log).toMatchObject({ status: "SENT", providerRef: "wamid.1", recipient: "9000000011" });
    expect(log.body).toContain("BKG-2026-00001 is confirmed");
    expect(await prisma.crmActivity.count({ where: { leadId: r.id, type: "WHATSAPP" } })).toBe(1);

    // an event with no approved template goes by email only — nothing on WhatsApp
    await notifyCustomer("DELIVERY_COMPLETED", { customerId, leadId: r.id, dedupeKey: "b1", data: { model: "City" } });
    expect(calls).toHaveLength(1);

    // no consent → logged as skipped, not sent
    const r2 = await captureLead(lead({ name: "Asha", mobile: "9000000012", consent: false }), ctx);
    const c2 = (await prisma.lead.findUniqueOrThrow({ where: { id: r2.id } })).customerId;
    await notifyCustomer("BOOKING_CONFIRMED", { customerId: c2, leadId: r2.id, dedupeKey: "b2", data: { model: "City", ref: "BKG-2" } });
    expect(calls).toHaveLength(1);
    expect(await prisma.communicationLog.findFirst({ where: { customerId: c2, channel: "WHATSAPP" } })).toMatchObject({ status: "SKIPPED" });
  });

  it("a Meta error is logged as failed; paused sending sends nothing; the test uses hello_world", async () => {
    const net = await network();
    await saveWhatsAppSettings(net.s.central, { ...settings, templates: { BOOKING_CONFIRMED: "booking_confirmed" } });
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ error: { message: "Template name does not exist in the translation" } }), { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);

    const r = await captureLead(lead({ mobile: "9000000013", consent: true }), ctx);
    const { customerId } = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
    await notifyCustomer("BOOKING_CONFIRMED", { customerId, leadId: r.id, dedupeKey: "x", data: { model: "City", ref: "BKG-3" } });
    expect(await prisma.communicationLog.findFirst({ where: { channel: "WHATSAPP" } })).toMatchObject({ status: "FAILED", error: "Template name does not exist in the translation" });

    const t = await testWhatsApp(net.s.central, "9000000013");
    expect(t.ok).toBe(false);
    expect(JSON.parse(String((fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit])[1].body)).template.name).toBe("hello_world");
    expect((await getWhatsAppSettings(net.s.central)).lastTestOk).toBe(false);

    await saveWhatsAppSettings(net.s.central, { ...settings, active: false, templates: { BOOKING_CONFIRMED: "booking_confirmed" } });
    const before = fetchMock.mock.calls.length;
    await notifyCustomer("BOOKING_CONFIRMED", { customerId, leadId: r.id, dedupeKey: "y", data: { model: "City", ref: "BKG-4" } });
    expect(fetchMock.mock.calls.length).toBe(before);
  });
});
