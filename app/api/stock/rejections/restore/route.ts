import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { dispositionSchema } from "@/features/rejections/schema";
import { restoreDamaged } from "@/lib/services/rejections";

export const dynamic = "force-dynamic";

// POST /api/stock/rejections/restore — release damaged stock back to available.
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const values = dispositionSchema.parse(await req.json());
    const row = await restoreDamaged(values, session.name);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}
