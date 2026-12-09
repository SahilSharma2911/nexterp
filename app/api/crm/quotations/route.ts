import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { quotationSchema } from "@/modules/crm/sales/schema";
import { createQuotation, listQuotations } from "@/lib/services/crm-sales";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  return NextResponse.json(await listQuotations({ status: req.nextUrl.searchParams.get("status") ?? undefined }));
}
export async function POST(req: NextRequest) {
  try { const v = quotationSchema.parse(await req.json()); const r = await createQuotation(v); return NextResponse.json(r, { status: 201 }); }
  catch (e) { return errorResponse(e); }
}
