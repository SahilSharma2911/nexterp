import { NextResponse, type NextRequest } from "next/server";
import { resolveScan } from "@/lib/services/scan";

export const dynamic = "force-dynamic";

// Resolve any scanned code — item, unit (serial) or batch — to a jump target.
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code") ?? "";
  return NextResponse.json(await resolveScan(code));
}
