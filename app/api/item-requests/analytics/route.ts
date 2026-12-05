import { NextResponse } from "next/server";
import { itemRequestAnalytics } from "@/lib/services/item-requests";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await itemRequestAnalytics());
}
