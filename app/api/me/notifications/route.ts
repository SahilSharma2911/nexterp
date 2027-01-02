import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { errorResponse } from "@/lib/api-server";
import { setEmailNotifications } from "@/lib/services/account";

export const dynamic = "force-dynamic";

const schema = z.object({ emailNotifications: z.boolean() });

// Self-service: turn platform emails on/off for the logged-in user.
export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  try {
    const v = schema.parse(await req.json());
    const me = await setEmailNotifications(session.id, v.emailNotifications);
    return NextResponse.json(me);
  } catch (e) {
    return errorResponse(e);
  }
}
