import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { signHandoverSchema } from "@/modules/dms/handover/schema";
import { revokeHandoverSignoff, signHandover } from "@/lib/services/handover";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = signHandoverSchema.parse(await req.json());
    const session = await getSession();
    const row = await signHandover(id, values, session?.name);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const session = await getSession();
    const row = await revokeHandoverSignoff(id, session?.name);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}
