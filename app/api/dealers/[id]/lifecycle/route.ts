import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { DEALER_STATUSES } from "@/lib/dealer-lifecycle";
import { changeDealerStatus, dealerLifecycle } from "@/lib/services/dealer-lifecycle";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ to: z.enum(DEALER_STATUSES), reason: z.string().trim().max(500).optional().nullable() });

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    return NextResponse.json(await dealerLifecycle(id));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const v = body.parse(await req.json());
    await changeDealerStatus(id, v.to, v.reason);
    return NextResponse.json(await dealerLifecycle(id));
  } catch (e) {
    return errorResponse(e);
  }
}
