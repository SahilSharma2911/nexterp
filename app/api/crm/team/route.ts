import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { appOrigin } from "@/lib/app-origin";
import { inviteUser, listTeam } from "@/lib/services/user-invites";

export const dynamic = "force-dynamic";

// Dealer logins (central sees every dealership's, a dealer owner / manager their
// own) and, for central, Seeka sales managers.
const body = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email("Enter a valid email address").max(200),
  /** Not needed for a Seeka sales manager (they aren't part of a dealership). */
  dealerId: z.string().uuid("Pick a dealership").optional().nullable().or(z.literal("")),
  crmRole: z.string().min(1),
});

export async function GET() {
  try {
    return NextResponse.json(await listTeam(await getCrmScope()));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const s = await getCrmScope();
    return NextResponse.json(await inviteUser(s, body.parse(await req.json()), appOrigin(req)), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
