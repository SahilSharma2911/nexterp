import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { priceSchema } from "@/modules/crm/sales/schema";
import { deletePrice, listPrices, upsertPrice } from "@/lib/services/crm-sales";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await getCrmScope();
    return NextResponse.json(await listPrices());
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const s = await getCrmScope();
    await upsertPrice(s, priceSchema.parse(await req.json()));
    return NextResponse.json(await listPrices());
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ message: "id required" }, { status: 400 });
    await deletePrice(s, id);
    return NextResponse.json(await listPrices());
  } catch (e) {
    return errorResponse(e);
  }
}
