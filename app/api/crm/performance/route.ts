import { NextResponse, type NextRequest } from "next/server";
import { dealerPerformance } from "@/lib/services/crm-performance";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const period = req.nextUrl.searchParams.get("period") ?? undefined;
  return NextResponse.json(await dealerPerformance(period));
}
