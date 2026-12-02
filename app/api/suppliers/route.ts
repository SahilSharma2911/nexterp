import { NextResponse, type NextRequest } from "next/server";
import { parseListParams } from "@/lib/api-list";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { supplierFormSchema } from "@/features/suppliers/schema";
import { createSupplier, listSuppliers } from "@/lib/services/suppliers";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const data = await listSuppliers(parseListParams(sp), {
    approvalStatus: sp.get("approvalStatus") ?? undefined,
    category: sp.get("category") ?? undefined,
  });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  try {
    const values = supplierFormSchema.parse(await req.json());
    const session = await getSession();
    const row = await createSupplier(values, session?.email);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
