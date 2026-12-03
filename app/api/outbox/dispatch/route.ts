import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { dispatchOutbox } from "@/lib/services/outbox";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const res = await dispatchOutbox();
    return NextResponse.json(res);
  } catch (e) {
    return errorResponse(e);
  }
}
