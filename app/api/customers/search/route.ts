import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { searchCustomersGlobal } from "@/lib/services/portal-customers";

export const dynamic = "force-dynamic";

// Staff global customer search (name / phone / email / PAN / code) with full
// contact + KYC info — powers the rich customer picker on the sale form.
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const q = req.nextUrl.searchParams.get("q") ?? "";
  return NextResponse.json(await searchCustomersGlobal(q));
}
