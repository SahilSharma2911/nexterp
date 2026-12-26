import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/auth";
import { open, seal } from "@/lib/secret-box";
import { checkLoginThrottle, clearLoginFailures, MAX_FAILURES, MAX_IP_FAILURES, noteLoginFailure } from "@/lib/services/login-throttle";
import { acceptInvite, inviteInfo, inviteUser, listTeam, passwordError, resendInvite, setLoginDisabled } from "@/lib/services/user-invites";
import { emailConfigured, getEmailSettings, saveEmailSettings } from "@/lib/services/email-settings";
import { resetDb } from "./helpers";
import { network } from "./crm-fixtures";

// Dealer logins by invite link, SMTP settings per scope, and the sign-in
// brute-force guard.

const ORIGIN = "http://crm.test";
const tokenOf = (link: string) => link.split("/invite/")[1];

describe("secret box", () => {
  it("round-trips and never stores the plain text", () => {
    const sealed = seal("smtp-pass-123");
    expect(sealed).not.toContain("smtp-pass-123");
    expect(open(sealed)).toBe("smtp-pass-123");
    expect(seal("x")).not.toBe(seal("x")); // random IV
    const [v, iv, tag, enc] = sealed.split(":");
    const flipped = (enc[0] === "A" ? "B" : "A") + enc.slice(1); // tampered ciphertext
    expect(() => open([v, iv, tag, flipped].join(":"))).toThrow();
  });

  it("password rule", () => {
    expect(passwordError("short1")).toMatch(/8/);
    expect(passwordError("longpassword")).toMatch(/number/);
    expect(passwordError("seeka2026ok")).toBeNull();
  });
});

describe("CRM — dealer logins by invite", () => {
  beforeEach(resetDb);

  it("central invites a dealer owner; the link sets the password once, then dies", async () => {
    const net = await network();
    const r = await inviteUser(net.s.central, { name: "Neha Shah", email: "Neha@DealerA.com", dealerId: net.dealerA.id, crmRole: "DEALER_OWNER" }, ORIGIN);
    expect(r.link).toMatch(/^http:\/\/crm\.test\/invite\/[A-Za-z0-9_-]{40,}$/);
    expect(r.emailed).toBe(false); // no SMTP in tests — the link is shown to copy instead
    const u = await prisma.user.findUniqueOrThrow({ where: { email: "neha@dealera.com" } });
    expect(u).toMatchObject({ role: "DEALER", dealerId: net.dealerA.id, crmRole: "DEALER_OWNER" });
    expect(await prisma.userInvite.count({ where: { tokenHash: tokenOf(r.link) } })).toBe(0); // only a hash is stored

    const team = await listTeam(net.s.central);
    expect(team.members.find((m) => m.email === "neha@dealera.com")?.status).toBe("INVITED");
    expect(await inviteInfo(tokenOf(r.link))).toMatchObject({ name: "Neha Shah", email: "neha@dealera.com" });

    await expect(acceptInvite(tokenOf(r.link), "weak")).rejects.toThrow(/8 characters/);
    await acceptInvite(tokenOf(r.link), "Seeka2026ok");
    expect(await verifyPassword("Seeka2026ok", (await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).passwordHash)).toBe(true);
    await expect(acceptInvite(tokenOf(r.link), "Another2026")).rejects.toThrow(/expired or was already used/);
    expect((await listTeam(net.s.central)).members.find((m) => m.id === u.id)?.status).toBe("ACTIVE");
    await expect(inviteUser(net.s.central, { name: "Dup", email: "neha@dealera.com", dealerId: net.dealerA.id, crmRole: "SALES_EXECUTIVE" }, ORIGIN)).rejects.toThrow(/already has a login/);
  });

  it("a dealer owner invites only their own staff, never an owner or another dealer's", async () => {
    const net = await network();
    await expect(inviteUser(net.s.ownerA, { name: "X", email: "x@b.com", dealerId: net.dealerB.id, crmRole: "SALES_EXECUTIVE" }, ORIGIN)).rejects.toThrow(/can't manage/);
    await expect(inviteUser(net.s.ownerA, { name: "Y", email: "y@a.com", dealerId: net.dealerA.id, crmRole: "DEALER_OWNER" }, ORIGIN)).rejects.toThrow(/central team/);
    await expect(inviteUser(net.s.execA, { name: "Z", email: "z@a.com", dealerId: net.dealerA.id, crmRole: "SALES_EXECUTIVE" }, ORIGIN)).rejects.toThrow();
    const r = await inviteUser(net.s.ownerA, { name: "Ravi Exec", email: "ravi@a.com", dealerId: net.dealerA.id, crmRole: "SALES_EXECUTIVE" }, ORIGIN);
    const own = await listTeam(net.s.ownerA);
    expect(own.members.every((m) => m.dealerId === net.dealerA.id)).toBe(true);
    expect(own.roles.map((x) => x.value)).not.toContain("DEALER_OWNER");

    // a fresh link kills the old one; disabling kills any open link
    const again = await resendInvite(net.s.ownerA, r.id, ORIGIN);
    await expect(inviteInfo(tokenOf(r.link))).rejects.toThrow(/expired/);
    await setLoginDisabled(net.s.ownerA, r.id, true);
    await expect(inviteInfo(tokenOf(again.link))).rejects.toThrow(/expired/);
    await expect(setLoginDisabled(net.s.ownerB, r.id, false)).rejects.toThrow(/can't manage/);
  });

  it("an expired link can't be used", async () => {
    const net = await network();
    const r = await inviteUser(net.s.central, { name: "Late", email: "late@a.com", dealerId: net.dealerA.id, crmRole: "SALES_EXECUTIVE" }, ORIGIN);
    await prisma.userInvite.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(acceptInvite(tokenOf(r.link), "Seeka2026ok")).rejects.toThrow(/expired/);
    expect((await listTeam(net.s.central)).members.find((m) => m.email === "late@a.com")?.status).toBe("EXPIRED");
  });
});

describe("CRM — email (SMTP) settings", () => {
  beforeEach(resetDb);

  it("central and each dealer owner keep their own SMTP; the password is encrypted and never returned", async () => {
    const net = await network();
    expect(await emailConfigured(net.dealerA.id)).toBe(false);
    await expect(getEmailSettings(net.s.execA)).rejects.toThrow(/owner \/ manager/);
    await expect(saveEmailSettings(net.s.central, { host: "not a host", port: 587, secure: false, username: "u", fromName: "", fromEmail: "a@b.com", active: true, password: "p" })).rejects.toThrow(/SMTP server/);
    await expect(saveEmailSettings(net.s.central, { host: "smtp.gmail.com", port: 587, secure: false, username: "u", fromName: "", fromEmail: "a@b.com", active: true })).rejects.toThrow(/password/);

    const c = await saveEmailSettings(net.s.central, { host: "smtp.gmail.com", port: 587, secure: false, username: "crm@seeka.in", password: "app-pass-1", fromName: "Seeka", fromEmail: "crm@seeka.in", active: true });
    expect(c).toMatchObject({ scope: "central", configured: true, hasPassword: true });
    expect(JSON.stringify(c)).not.toContain("app-pass-1");
    const row = await prisma.emailSettings.findUniqueOrThrow({ where: { scope: "central" } });
    expect(row.passwordEnc).not.toContain("app-pass-1");
    expect(open(row.passwordEnc)).toBe("app-pass-1");
    expect(await emailConfigured(net.dealerA.id)).toBe(true); // falls back to central

    await saveEmailSettings(net.s.ownerA, { host: "smtp.zoho.in", port: 465, secure: true, username: "sales@dealera.com", password: "dealer-pass", fromName: "Dealer A", fromEmail: "sales@dealera.com", active: true });
    expect((await getEmailSettings(net.s.ownerA)).host).toBe("smtp.zoho.in");
    expect((await getEmailSettings(net.s.central)).host).toBe("smtp.gmail.com");
    // keeping the saved password when the field is left blank
    await saveEmailSettings(net.s.ownerA, { host: "smtp.zoho.in", port: 465, secure: true, username: "sales@dealera.com", password: "", fromName: "Dealer A Sales", fromEmail: "sales@dealera.com", active: true });
    expect(open((await prisma.emailSettings.findUniqueOrThrow({ where: { scope: net.dealerA.id } })).passwordEnc)).toBe("dealer-pass");
  });
});

describe("sign-in brute-force guard", () => {
  beforeEach(resetDb);

  it(`locks an email after ${MAX_FAILURES} failures; success clears it; a shared office IP only locks on a real flood`, async () => {
    for (let i = 0; i < MAX_FAILURES - 1; i++) await noteLoginFailure({ email: "a@b.com", ip: "1.1.1.1" });
    await expect(checkLoginThrottle({ email: "a@b.com" })).resolves.toBeUndefined();
    await noteLoginFailure({ email: "A@b.com", ip: "1.1.1.1" });
    await expect(checkLoginThrottle({ email: "a@b.com" })).rejects.toThrow(/Too many attempts/);
    // the shared office IP is NOT locked by one person's typos…
    await expect(checkLoginThrottle({ email: "colleague@b.com", ip: "1.1.1.1" })).resolves.toBeUndefined();
    // …only by a real flood from it
    for (let i = 0; i < MAX_IP_FAILURES; i++) await noteLoginFailure({ ip: "9.9.9.9" });
    await expect(checkLoginThrottle({ ip: "9.9.9.9" })).rejects.toThrow(/Too many attempts/);
    await expect(checkLoginThrottle({ email: "other@b.com", ip: "2.2.2.2" })).resolves.toBeUndefined();
    await clearLoginFailures("a@b.com");
    await expect(checkLoginThrottle({ email: "a@b.com" })).resolves.toBeUndefined();
  });
});
