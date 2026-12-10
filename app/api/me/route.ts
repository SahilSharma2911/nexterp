import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { errorResponse } from "@/lib/api-server";
import { getMe, updateProfile } from "@/lib/services/account";
import { SESSION_COOKIE, signSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  const me = await getMe(session.id);
  if (!me) return NextResponse.json({ message: "Not found" }, { status: 404 });
  return NextResponse.json(me);
}

// Stored image path from our own /api/uploads — may be relative (dev disk) or
// absolute (S3 in prod), so don't enforce URL format.
const imagePath = z.string().trim().nullable().optional();
const patchSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  avatarUrl: imagePath,
  bannerUrl: imagePath,
});

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  try {
    const v = patchSchema.parse(await req.json());
    const me = await updateProfile(session.id, {
      name: v.name,
      avatarUrl: v.avatarUrl ? v.avatarUrl : null,
      bannerUrl: v.bannerUrl ? v.bannerUrl : null,
    });
    // Re-issue the session so the header/menu reflect the new name & photo now.
    const token = await signSession({
      id: session.id,
      email: session.email,
      name: me.name,
      role: session.role,
      w: session.w,
      n: session.n,
      dealerId: session.dealerId,
      avatarUrl: me.avatarUrl ?? undefined,
    });
    const res = NextResponse.json(me);
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24,
    });
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
