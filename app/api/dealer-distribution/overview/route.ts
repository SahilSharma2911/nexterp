import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanNav } from "@/lib/permissions";
import { dealerDistributionOverview } from "@/lib/services/dealer-stock";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getSession();
    if (!session || !sessionCanNav(session, "stock"))
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json(await dealerDistributionOverview());
  } catch (e) {
    return errorResponse(e);
  }
}
