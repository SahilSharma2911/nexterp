import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { errorResponse } from "@/lib/api-server";
import { changeMyPassword } from "@/lib/services/account";

export const dynamic = "force-dynamic";

const schema = z.object({
  currentPassword: z.string().min(1, "Enter your current password"),
  newPassword: z.string().min(6, "New password must be at least 6 characters"),
});

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  try {
    const v = schema.parse(await req.json());
    await changeMyPassword(session.id, v.currentPassword, v.newPassword);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
