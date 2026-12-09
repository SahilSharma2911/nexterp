import { NextResponse, type NextRequest } from "next/server";
import { parseListParams } from "@/lib/api-list";
import { errorResponse } from "@/lib/api-server";
import { faultCodeFormSchema } from "@/modules/dms/fault-codes/schema";
import { createFaultCode, listFaultCodes } from "@/lib/services/fault-codes";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const data = await listFaultCodes(parseListParams(req.nextUrl.searchParams));
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  try {
    const values = faultCodeFormSchema.parse(await req.json());
    const row = await createFaultCode(values);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
