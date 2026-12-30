import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { receiveWebhook, verifySubscription } from "@/lib/services/meta-leads";

export const dynamic = "force-dynamic";

// Meta Lead Ads webhook (lib/services/meta-leads.ts). GET is Meta's one-time
// check of the callback URL; POST carries new leads, signed with the app secret.

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const challenge = await verifySubscription(sp.get("hub.mode"), sp.get("hub.verify_token"), sp.get("hub.challenge"));
  if (challenge === null) return new NextResponse("Forbidden", { status: 403 });
  return new NextResponse(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
}

export async function POST(req: NextRequest) {
  try {
    if (Number(req.headers.get("content-length") ?? 0) > 1_000_000)
      return NextResponse.json({ message: "Request body too large" }, { status: 413 });
    const raw = await req.text();
    return NextResponse.json(await receiveWebhook(raw, req.headers.get("x-hub-signature-256")));
  } catch (e) {
    return errorResponse(e);
  }
}
