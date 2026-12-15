import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { reportDamageSchema } from "@/features/rejections/schema";
import { listRejections, reportDamage } from "@/lib/services/rejections";

export const dynamic = "force-dynamic";

// GET /api/stock/rejections — the reject register (open damaged + history).
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ open: [], events: [] }, { status: 401 });
  return NextResponse.json(await listRejections());
}

// POST /api/stock/rejections — report stock as damaged / rejected.
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const values = reportDamageSchema.parse(await req.json());
    const row = await reportDamage(values, session.name);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
