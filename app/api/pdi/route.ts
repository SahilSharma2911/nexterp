import { NextResponse, type NextRequest } from "next/server";
import { parseListParams } from "@/lib/api-list";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { createPdiSchema } from "@/modules/dms/pdi/schema";
import { createPdi, listPdi } from "@/lib/services/pdi";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const data = await listPdi(parseListParams(sp), {
    status: sp.get("status") ?? undefined,
    vehicleId: sp.get("vehicle") ?? undefined,
  });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  try {
    const values = createPdiSchema.parse(await req.json());
    const session = await getSession();
    const row = await createPdi(values, session?.name);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
