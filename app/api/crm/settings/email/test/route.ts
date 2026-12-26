import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { prisma } from "@/lib/prisma";
import { testEmailSettings } from "@/lib/services/email-settings";

export const dynamic = "force-dynamic";

// Sends a test email to the signed-in user's own address.
export async function POST() {
  try {
    const s = await getCrmScope();
    const me = await prisma.user.findUnique({ where: { id: s.userId }, select: { email: true } });
    return NextResponse.json({ ...(await testEmailSettings(s, me?.email ?? "")), to: me?.email ?? null });
  } catch (e) {
    return errorResponse(e);
  }
}
