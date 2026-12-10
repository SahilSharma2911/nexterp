import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { dealerDetail } from "@/lib/services/dealers";

export const dynamic = "force-dynamic";

// Dealer-portal summary. The dealer is taken from the session (never the client)
// so a dealer can only ever see their own dealership's data.
export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "DEALER" || !session.dealerId) {
    return NextResponse.json({ message: "Dealer portal access only." }, { status: 403 });
  }
  const detail = await dealerDetail(session.dealerId);
  if (!detail) {
    return NextResponse.json({ message: "Your dealership record was not found." }, { status: 404 });
  }
  return NextResponse.json(detail);
}
