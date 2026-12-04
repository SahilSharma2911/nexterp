import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSupplierPayments } from "@/lib/services/supplier-transactions";
import { getSession } from "@/lib/auth";
import { canSeeFinancialPii } from "@/lib/field-mask";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// Payment history is finance-only (ACCOUNTS / ADMIN).
export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const session = await getSession();
    if (!canSeeFinancialPii(session?.role))
      return NextResponse.json(
        { message: "Payment history is restricted to the finance team." },
        { status: 403 },
      );
    const { id } = await params;
    return NextResponse.json({ payments: await getSupplierPayments(id) });
  } catch (e) {
    return errorResponse(e);
  }
}
