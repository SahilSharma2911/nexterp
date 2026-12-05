import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { rejectItemRequest } from "@/lib/services/item-requests";

export const dynamic = "force-dynamic";

const body = z.object({ reason: z.string().trim().min(1, "Give a reason") });

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { reason } = body.parse(await req.json());
    const session = await getSession();
    return NextResponse.json(await rejectItemRequest(id, reason, session?.name));
  } catch (e) {
    return errorResponse(e);
  }
}
