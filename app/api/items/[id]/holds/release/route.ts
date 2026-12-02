import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { releaseHoldSchema } from "@/features/stock-status/schema";
import { releaseStock } from "@/lib/services/stock-status";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const body = await req.json();
    const values = releaseHoldSchema.parse({ ...body, itemId: id });
    const session = await getSession();
    const row = await releaseStock(values, session?.name);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}
