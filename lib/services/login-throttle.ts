import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";

// Brute-force guard for sign-in (and invite acceptance). Failures are counted
// per email and per IP in a fixed window, in the database so every server
// instance agrees. Too many → locked for LOCK_MINUTES. A success clears the
// email's counter.

export const MAX_FAILURES = 5; // per email
/** Per IP: much higher — a dealership office shares one IP, so one person's typos mustn't lock the whole team out. */
export const MAX_IP_FAILURES = 50;
export const WINDOW_MINUTES = 15;
export const LOCK_MINUTES = 15;

const keys = (v: { email?: string | null; ip?: string | null }) =>
  [v.email ? `email:${v.email.trim().toLowerCase()}` : null, v.ip ? `ip:${v.ip}` : null].filter(Boolean) as string[];

export async function checkLoginThrottle(v: { email?: string | null; ip?: string | null }) {
  const rows = await prisma.loginAttempt.findMany({ where: { key: { in: keys(v) } } });
  const now = Date.now();
  const locked = rows.find((r) => r.lockedUntil && r.lockedUntil.getTime() > now);
  if (locked) {
    const mins = Math.ceil((locked.lockedUntil!.getTime() - now) / 60_000);
    throw new HttpError(429, `Too many attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`);
  }
}

export async function noteLoginFailure(v: { email?: string | null; ip?: string | null }) {
  const now = new Date();
  const windowFrom = new Date(now.getTime() - WINDOW_MINUTES * 60_000);
  for (const key of keys(v)) {
    const r = await prisma.loginAttempt.findUnique({ where: { key } });
    const fresh = !r || r.windowStart < windowFrom;
    const count = fresh ? 1 : r!.count + 1;
    const limit = key.startsWith("ip:") ? MAX_IP_FAILURES : MAX_FAILURES;
    const lockedUntil = count >= limit ? new Date(now.getTime() + LOCK_MINUTES * 60_000) : null;
    await prisma.loginAttempt.upsert({
      where: { key },
      update: { count: lockedUntil ? 0 : count, windowStart: fresh ? now : r!.windowStart, lockedUntil },
      create: { key, count, windowStart: now, lockedUntil },
    });
  }
}

export async function clearLoginFailures(email: string) {
  await prisma.loginAttempt.deleteMany({ where: { key: `email:${email.trim().toLowerCase()}` } });
}
