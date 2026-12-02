import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { setSignoffSchema } from "@/modules/dms/pdi/schema";
import { setPdiSignoff } from "@/lib/services/pdi";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = setSignoffSchema.parse(await req.json());
    const session = await getSession();
    const row = await setPdiSignoff(id, values, session?.name);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}
