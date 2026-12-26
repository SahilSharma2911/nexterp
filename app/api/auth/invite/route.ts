import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { acceptInvite, inviteInfo } from "@/lib/services/user-invites";
import { assertBodySize } from "@/lib/public-request";
import { checkLoginThrottle, noteLoginFailure } from "@/lib/services/login-throttle";

export const dynamic = "force-dynamic";

// Public: look up and accept a one-time invite link (set your password).
export async function GET(req: NextRequest) {
  try {
    return NextResponse.json(await inviteInfo(req.nextUrl.searchParams.get("token") ?? ""));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    assertBodySize(req, 2_000);
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    await checkLoginThrottle({ ip });
    const v = z.object({ token: z.string().min(20).max(100), password: z.string().min(1).max(200) }).parse(await req.json());
    try {
      return NextResponse.json(await acceptInvite(v.token, v.password));
    } catch (e) {
      await noteLoginFailure({ ip });
      throw e;
    }
  } catch (e) {
    return errorResponse(e);
  }
}
