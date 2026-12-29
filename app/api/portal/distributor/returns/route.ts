import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { getDistributorInfo } from "@/lib/services/distributor-allocation";
import {
  escalateDealerReturn,
  declineDealerReturnByDistributor,
  forwardReplacementToDealer,
} from "@/lib/services/dealer-returns";

export const dynamic = "force-dynamic";

// A distributor reviews a child dealer's return: escalate it up to Seeka, or
// decline it back to the dealer. The distributor is escalate-only — it never
// scraps/replaces itself.
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.dealerId)
      return NextResponse.json({ message: "Not a dealer login" }, { status: 403 });

    const info = await getDistributorInfo(session.dealerId);
    if (!info?.isDistributor)
      return NextResponse.json(
        { message: "Only a distributor can review its dealers' returns" },
        { status: 403 },
      );

    const body = await req.json();
    const id = String(body.id ?? "");
    const note = body.note ? String(body.note) : undefined;
    if (!id) return NextResponse.json({ message: "Missing return id" }, { status: 400 });

    if (body.action === "decline") {
      await declineDealerReturnByDistributor(id, session.dealerId, note);
    } else if (body.action === "forward") {
      await forwardReplacementToDealer(session.dealerId, id, session.name);
    } else {
      await escalateDealerReturn(id, session.dealerId, note, session.name);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
