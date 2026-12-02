import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { holdSchema } from "@/features/stock-status/schema";
import { getItemHolds, holdStock } from "@/lib/services/stock-status";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const rows = await getItemHolds(id);
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const body = await req.json();
    const values = holdSchema.parse({ ...body, itemId: id });
    const session = await getSession();
    const row = await holdStock(values, session?.name);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
