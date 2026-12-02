import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { arriveSchema } from "@/modules/dms/gate-pass/schema";
import { arriveGatePass } from "@/lib/services/gate-pass";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = arriveSchema.parse(await req.json());
    const session = await getSession();
    const row = await arriveGatePass(id, values, session?.name);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}
