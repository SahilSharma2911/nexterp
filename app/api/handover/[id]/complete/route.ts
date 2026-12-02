import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { completeHandover } from "@/lib/services/handover";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const session = await getSession();
    const row = await completeHandover(id, session?.name);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}
