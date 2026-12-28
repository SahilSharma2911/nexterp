import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import {
  getDistributorInfo,
  fulfilChildRequest,
} from "@/lib/services/distributor-allocation";

export const dynamic = "force-dynamic";

// A distributor fulfils one of its dealers' open requests from its own stock.
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.dealerId)
      return NextResponse.json({ message: "Not a dealer login" }, { status: 403 });

    const info = await getDistributorInfo(session.dealerId);
    if (!info?.isDistributor)
      return NextResponse.json(
        { message: "Only a distributor can fulfil its dealers' requests" },
        { status: 403 },
      );

    const body = await req.json();
    const result = await fulfilChildRequest(
      { distributorId: session.dealerId, requestId: String(body.requestId ?? "") },
      session.name,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
