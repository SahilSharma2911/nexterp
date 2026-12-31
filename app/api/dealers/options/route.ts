import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { dealerOptions } from "@/lib/services/dealers";

export const dynamic = "force-dynamic";

// Dealer pickers. A CRM login below central (a Seeka sales manager, a dealer)
// only ever gets its own dealer(s); everyone else the whole active network.
export async function GET() {
  try {
    const s = await getCrmScope();
    return NextResponse.json(await dealerOptions(s.dealerIds));
  } catch (e) {
    return errorResponse(e);
  }
}
