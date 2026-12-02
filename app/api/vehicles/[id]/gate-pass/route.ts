import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { gatePassDetailsSchema } from "@/modules/dms/gate-pass/schema";
import { createGatePass, listVehicleGatePasses } from "@/lib/services/gate-pass";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const rows = await listVehicleGatePasses(id);
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = gatePassDetailsSchema.parse(await req.json());
    const session = await getSession();
    const row = await createGatePass(id, values, session?.name);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
