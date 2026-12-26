import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import {
  SESSION_COOKIE,
  verifySession,
  type SessionUser,
} from "@/lib/session";
import {
  sessionCanWrite,
  sessionCanNav,
  sessionCanApprove,
  type Area,
} from "@/lib/permissions";
import { generatePassword } from "@/lib/password";

// Server-only auth helpers (bcrypt + reading the session cookie).

export function hashPassword(pw: string): Promise<string> {
  return bcrypt.hash(pw, 10);
}

// A readable but strong temporary password for user onboarding, e.g. "Seeka-7F3KQ9".
export const generateTempPassword = generatePassword;

export function verifyPassword(pw: string, hash: string): Promise<boolean> {
  return bcrypt.compare(pw, hash);
}

export async function getSession(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? verifySession(token) : null;
}

// Server-side write check for gating controls in server components.
export async function canWriteServer(area: Area): Promise<boolean> {
  const s = await getSession();
  return s ? sessionCanWrite(s, area) : false;
}

// Server-side approve check (maker-checker). Reads the session's approvable
// areas, which are baked at login from the Role Access matrix.
export async function canApproveServer(area: Area): Promise<boolean> {
  const s = await getSession();
  return s ? sessionCanApprove(s, area) : false;
}

// Reusable nav-permission guard for server components. Reads the session once
// and returns a `can(area)` predicate. Use this to hide dashboard SECTIONS that
// belong to a module the viewer can't access — e.g. the Inventory dashboard is
// stock-gated, but its embedded Stock Trade block is Buying/Selling, so each
// cross-module section should be wrapped in `can("buying")` / `can("selling")`.
// Fetch the data for a section only when its `can(...)` is true.
export async function navGuard(): Promise<(area: Area) => boolean> {
  const s = await getSession();
  return (area: Area) => (s ? sessionCanNav(s, area) : false);
}
