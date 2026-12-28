import { NextResponse } from "next/server";
import { faultCodeOptions } from "@/lib/services/fault-codes";

export const dynamic = "force-dynamic";

// Active fault codes for the claim-form picker.
export async function GET() {
  return NextResponse.json(await faultCodeOptions());
}
