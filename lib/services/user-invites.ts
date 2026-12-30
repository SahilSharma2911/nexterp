import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { hashPassword } from "@/lib/auth";
import { recordAudit } from "@/lib/services/audit-log";
import { sendEmail } from "@/lib/services/email-settings";
import { renderEmailHtml } from "@/lib/email-layout";
import { CRM_ROLE_LABELS, canApproveDiscount, type CrmScope } from "@/lib/crm-access";

// Logins for dealer staff, created from CRM Settings → Team & logins. The new
// user gets a one-time link (emailed if SMTP is set up, and shown to copy) to
// set their own password — no one else ever sees or types it. Only a hash of
// the token is stored; links expire after INVITE_DAYS and die once used.

export const INVITE_DAYS = 7;
const DEALER_ROLES = ["DEALER_OWNER", "DEALER_MANAGER", "SALES_MANAGER", "SALES_EXECUTIVE"] as const;
/** Seeka-side role central can create here: looks after the dealers it's put on. */
const SEEKA_MANAGER = "REGIONAL_MANAGER";
/** Roles a dealer owner / manager may hand out inside their own dealership. */
const STAFF_ROLES = ["DEALER_MANAGER", "SALES_MANAGER", "SALES_EXECUTIVE"];

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Who may manage logins for which dealership. */
function assertCanManage(s: CrmScope, dealerId: string, crmRole?: string) {
  if (s.level === "central") return;
  if (s.level === "dealer" && s.dealerId === dealerId && canApproveDiscount(s)) {
    if (crmRole && !STAFF_ROLES.includes(crmRole)) throw new HttpError(403, "Only the central team can add a dealer owner.");
    return;
  }
  throw new HttpError(403, "You can't manage logins for this dealership.");
}

export type TeamMember = {
  id: string; name: string; email: string; crmRole: string | null; roleLabel: string;
  dealerId: string | null; dealer: string | null;
  status: "ACTIVE" | "INVITED" | "EXPIRED" | "DISABLED";
  invitedAt: string | null;
};

export async function listTeam(s: CrmScope): Promise<{ members: TeamMember[]; dealers: { id: string; name: string }[]; roles: { value: string; label: string }[] }> {
  if (!(s.level === "central" || (s.level === "dealer" && canApproveDiscount(s))))
    throw new HttpError(403, "Only the central team or a dealer owner / manager can manage logins.");
  const where = s.level === "central"
    ? { OR: [{ role: "DEALER" as const }, { crmRole: SEEKA_MANAGER }] }
    : { role: "DEALER" as const, dealerId: s.dealerId };
  const users = await prisma.user.findMany({
    where, orderBy: [{ dealer: { name: "asc" } }, { name: "asc" }], take: 2000,
    select: {
      id: true, name: true, email: true, crmRole: true, disabled: true, dealerId: true, dealer: { select: { name: true } },
      invites: { orderBy: { createdAt: "desc" }, select: { usedAt: true, expiresAt: true, createdAt: true } },
    },
  });
  const now = Date.now();
  const members = users.map((u) => {
    const used = u.invites.some((i) => i.usedAt);
    const last = u.invites[0];
    const status: TeamMember["status"] = u.disabled ? "DISABLED"
      : used || !last ? "ACTIVE"
        : last.expiresAt.getTime() < now ? "EXPIRED" : "INVITED";
    return {
      id: u.id, name: u.name, email: u.email, crmRole: u.crmRole,
      roleLabel: u.crmRole ? CRM_ROLE_LABELS[u.crmRole as keyof typeof CRM_ROLE_LABELS] ?? u.crmRole : "Dealer login",
      dealerId: u.dealerId, dealer: u.dealer?.name ?? null, status, invitedAt: last?.createdAt.toISOString() ?? null,
    };
  });
  const dealers = s.level === "central"
    ? await prisma.dealer.findMany({ where: { disabled: false }, orderBy: { name: "asc" }, select: { id: true, name: true } })
    : s.dealerId ? await prisma.dealer.findMany({ where: { id: s.dealerId }, select: { id: true, name: true } }) : [];
  const allowed = s.level === "central" ? [...DEALER_ROLES, SEEKA_MANAGER] : STAFF_ROLES;
  return { members, dealers, roles: allowed.map((r) => ({ value: r, label: CRM_ROLE_LABELS[r as keyof typeof CRM_ROLE_LABELS] })) };
}

async function issueInvite(s: CrmScope, user: { id: string; name: string; email: string; dealerId: string | null }, origin: string) {
  const token = randomBytes(32).toString("base64url");
  // Older unused links stop working when a new one is issued.
  await prisma.userInvite.updateMany({ where: { userId: user.id, usedAt: null }, data: { expiresAt: new Date() } });
  await prisma.userInvite.create({
    data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000), createdBy: s.userName },
  });
  const link = `${origin.replace(/\/$/, "")}/invite/${token}`;
  const dealer = user.dealerId ? (await prisma.dealer.findUnique({ where: { id: user.dealerId }, select: { name: true } }))?.name : null;
  const mail = await sendEmail({
    dealerId: null, // invites come from the central account
    to: user.email,
    subject: "Your Seeka CRM login",
    html: renderEmailHtml({
      eyebrow: "Seeka CRM", title: "Your login is ready",
      body: `Hi ${user.name},

${s.userName} has set up a Seeka CRM login for you${dealer ? ` at ${dealer}` : ""}. Choose your password with the button below. The link works once and expires in ${INVITE_DAYS} days.`,
      details: [["Login email", user.email], ["Dealership", dealer]],
      cta: { label: "Choose your password", url: link },
      footnote: `If the button doesn't work, copy this link into your browser: ${link}`,
      origin: process.env.APP_URL,
    }),
    text: [
      `Hi ${user.name},`,
      "",
      `${s.userName} has set up a Seeka CRM login for you${dealer ? ` at ${dealer}` : ""}.`,
      `Open this link to choose your password (it works once and expires in ${INVITE_DAYS} days):`,
      link,
      "",
      `Your login email: ${user.email}`,
    ].join("\n"),
  });
  return { link, emailed: mail.ok, emailError: mail.ok ? null : mail.error };
}

export async function inviteUser(
  s: CrmScope,
  v: { name: string; email: string; dealerId?: string | null; crmRole: string },
  origin: string,
) {
  const seekaManager = v.crmRole === SEEKA_MANAGER;
  if (seekaManager) {
    // A Seeka staff login, not a dealership's — central only.
    if (s.level !== "central") throw new HttpError(403, "Only the central team can add a Seeka sales manager.");
  } else {
    if (!v.dealerId) throw new HttpError(422, "Pick a dealership.");
    assertCanManage(s, v.dealerId, v.crmRole);
    if (!(DEALER_ROLES as readonly string[]).includes(v.crmRole)) throw new HttpError(422, "Pick a role.");
  }
  const email = v.email.trim().toLowerCase();
  if (!EMAIL.test(email)) throw new HttpError(422, "Enter a valid email address.");
  if (v.name.trim().length < 2) throw new HttpError(422, "Enter the person's name.");
  if (!seekaManager) {
    const dealer = await prisma.dealer.findFirst({ where: { id: v.dealerId!, disabled: false }, select: { id: true } });
    if (!dealer) throw new HttpError(422, "Pick an active dealership.");
  }
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } }))
    throw new HttpError(409, "Someone already has a login with that email.");
  // Unusable random password until they set their own from the link.
  const user = await prisma.user.create({
    data: {
      name: v.name.trim(), email, crmRole: v.crmRole,
      ...(seekaManager ? { role: "CRM" as const, dealerId: null } : { role: "DEALER" as const, dealerId: v.dealerId! }),
      passwordHash: await hashPassword(randomBytes(32).toString("hex")),
    },
    select: { id: true, name: true, email: true, dealerId: true },
  });
  const r = await issueInvite(s, user, origin);
  await recordAudit(prisma, { entity: "User", entityId: user.id, entityLabel: email, action: "INVITED", actor: s.userName, detail: { dealerId: v.dealerId, crmRole: v.crmRole } });
  return { id: user.id, ...r };
}

export async function resendInvite(s: CrmScope, userId: string, origin: string) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, dealerId: true, role: true, disabled: true, crmRole: true } });
  if (u?.crmRole === SEEKA_MANAGER) {
    if (s.level !== "central") throw new HttpError(404, "Login not found");
  } else {
    if (!u || u.role !== "DEALER" || !u.dealerId) throw new HttpError(404, "Login not found");
    assertCanManage(s, u.dealerId);
  }
  if (!u) throw new HttpError(404, "Login not found");
  if (u.disabled) throw new HttpError(409, "Enable the login first.");
  const r = await issueInvite(s, u, origin);
  await recordAudit(prisma, { entity: "User", entityId: u.id, entityLabel: u.email, action: "INVITE_RESENT", actor: s.userName });
  return r;
}

export async function setLoginDisabled(s: CrmScope, userId: string, disabled: boolean) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, dealerId: true, role: true, crmRole: true } });
  if (u?.crmRole === SEEKA_MANAGER) {
    if (s.level !== "central") throw new HttpError(404, "Login not found");
  } else {
    if (!u || u.role !== "DEALER" || !u.dealerId) throw new HttpError(404, "Login not found");
    assertCanManage(s, u.dealerId);
  }
  if (!u) throw new HttpError(404, "Login not found");
  if (u.id === s.userId) throw new HttpError(409, "You can't disable your own login.");
  await prisma.user.update({ where: { id: userId }, data: { disabled } });
  if (disabled) await prisma.userInvite.updateMany({ where: { userId, usedAt: null }, data: { expiresAt: new Date() } });
  await recordAudit(prisma, { entity: "User", entityId: u.id, entityLabel: u.email, action: disabled ? "DISABLED" : "ENABLED", actor: s.userName });
}

// ── Accepting an invite (public, no session) ────────────────────────────────
async function liveInvite(token: string) {
  if (!/^[A-Za-z0-9_-]{30,64}$/.test(token)) return null;
  const inv = await prisma.userInvite.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, usedAt: true, expiresAt: true, user: { select: { id: true, name: true, email: true, disabled: true } } },
  });
  if (!inv || inv.usedAt || inv.expiresAt.getTime() < Date.now() || inv.user.disabled) return null;
  return inv;
}

export async function inviteInfo(token: string) {
  const inv = await liveInvite(token);
  if (!inv) throw new HttpError(410, "This link has expired or was already used. Ask your administrator for a new one.");
  return { name: inv.user.name, email: inv.user.email };
}

/** At least 8 characters with a letter and a number. */
export function passwordError(p: string): string | null {
  if (p.length < 8) return "Use at least 8 characters.";
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return "Use letters and at least one number.";
  return null;
}

export async function acceptInvite(token: string, password: string) {
  const inv = await liveInvite(token);
  if (!inv) throw new HttpError(410, "This link has expired or was already used. Ask your administrator for a new one.");
  const err = passwordError(password);
  if (err) throw new HttpError(422, err);
  // Claim the link first so two submissions can't both use it.
  const claim = await prisma.userInvite.updateMany({ where: { id: inv.id, usedAt: null }, data: { usedAt: new Date() } });
  if (!claim.count) throw new HttpError(410, "This link was already used.");
  await prisma.user.update({ where: { id: inv.user.id }, data: { passwordHash: await hashPassword(password) } });
  await prisma.userInvite.updateMany({ where: { userId: inv.user.id, usedAt: null }, data: { expiresAt: new Date() } });
  await recordAudit(prisma, { entity: "User", entityId: inv.user.id, entityLabel: inv.user.email, action: "INVITE_ACCEPTED", actor: inv.user.email });
  return { email: inv.user.email };
}
