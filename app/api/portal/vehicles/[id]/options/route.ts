import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { portalDeliverOptions } from "@/lib/services/portal-vehicle";

export const dynamic = "force-dynamic";

// Warranty plans + the dealer's own customers + accessory items for the deliver
// dialog on the portal. (id param kept for a consistent route shape.)
export async function GET() {
  try {
    const session = await getSession();
    if (!session?.dealerId)
      return NextResponse.json({ message: "Not a dealer login" }, { status: 403 });
    return NextResponse.json(await portalDeliverOptions(session.dealerId));
  } catch (e) {
    return errorResponse(e);
  }
}
