import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { createHandoverSchema } from "@/modules/dms/handover/schema";
import { createHandover, getVehicleHandover } from "@/lib/services/handover";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const row = await getVehicleHandover(id);
  return NextResponse.json(row);
}

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = createHandoverSchema.parse(await req.json().catch(() => ({})));
    const session = await getSession();
    const row = await createHandover(id, values, session?.name);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
