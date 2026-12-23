import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/auth";
import { SESSION_COOKIE, signSession } from "@/lib/session";
import { effectivePerms } from "@/lib/services/rbac";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const { email, password } = await req.json().catch(() => ({}));
  const invalid = () =>
    NextResponse.json({ message: "Invalid email or password" }, { status: 401 });

  if (!email || !password) return invalid();

  const user = await prisma.user.findUnique({
    where: { email: String(email).toLowerCase().trim() },
    include: { dealer: { select: { disabled: true } } },
  });
  if (!user || user.disabled) return invalid();
  // A dealer login can't be used once its dealership is deactivated.
  if (user.role === "DEALER" && (!user.dealerId || user.dealer?.disabled))
    return NextResponse.json({ message: "This dealership's access is inactive." }, { status: 403 });
  if (!(await verifyPassword(String(password), user.passwordHash))) return invalid();

  const perms = await effectivePerms(user.role);
  const token = await signSession({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    w: perms.w,
    n: perms.n,
    dealerId: user.dealerId ?? undefined,
    warehouseId: user.warehouseId ?? undefined,
    avatarUrl: user.avatarUrl ?? undefined,
  });

  const res = NextResponse.json({
    ok: true,
    user: { name: user.name, role: user.role },
  });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
  return res;
}
