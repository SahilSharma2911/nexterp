import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { appOrigin } from "@/lib/app-origin";
import { resendInvite } from "@/lib/services/user-invites";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

// Issue a fresh invite link (the old one stops working).
export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    return NextResponse.json(await resendInvite(s, id, appOrigin(req)));
  } catch (e) {
    return errorResponse(e);
  }
}
