import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSupplierTransactions } from "@/lib/services/supplier-transactions";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    return NextResponse.json(await getSupplierTransactions(id));
  } catch (e) {
    return errorResponse(e);
  }
}
