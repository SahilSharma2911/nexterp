import { SignJWT, jwtVerify } from "jose";
import type { Role, Area } from "@/lib/permissions";

// Edge- and node-safe JWT session (no DB, no bcrypt). Used by middleware and
// server code alike.

export const SESSION_COOKIE = "nx_session";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  // Effective per-module permissions, baked in at login from the editable role
  // matrix. Optional for backward-compat with tokens issued before RBAC; the
  // permission checks fall back to role defaults when these are absent.
  w?: Area[]; // writable areas
  n?: Area[]; // navigable areas
  // Set only for DEALER-role logins — scopes the portal to one dealer.
  dealerId?: string;
  // Set only for PRODUCTION-role logins — scopes the stock view to one store.
  warehouseId?: string;
  avatarUrl?: string; // profile photo for the user menu
};

function secret() {
  return new TextEncoder().encode(
    process.env.AUTH_SECRET || "dev-insecure-secret-change-me",
  );
}

export async function signSession(user: SessionUser): Promise<string> {
  return new SignJWT({
    email: user.email,
    name: user.name,
    role: user.role,
    w: user.w,
    n: user.n,
    dealerId: user.dealerId,
    warehouseId: user.warehouseId,
    avatarUrl: user.avatarUrl,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(secret());
}

export async function verifySession(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    return {
      id: String(payload.sub),
      email: String(payload.email),
      name: String(payload.name),
      role: payload.role as Role,
      w: Array.isArray(payload.w) ? (payload.w as Area[]) : undefined,
      n: Array.isArray(payload.n) ? (payload.n as Area[]) : undefined,
      dealerId: typeof payload.dealerId === "string" ? payload.dealerId : undefined,
      warehouseId: typeof payload.warehouseId === "string" ? payload.warehouseId : undefined,
      avatarUrl: typeof payload.avatarUrl === "string" ? payload.avatarUrl : undefined,
    };
  } catch {
    return null;
  }
}
