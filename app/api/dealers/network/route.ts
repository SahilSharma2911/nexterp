import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { dealerNetwork } from "@/lib/services/dealers";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await dealerNetwork());
  } catch (e) {
    return errorResponse(e);
  }
}
