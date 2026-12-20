import { NextResponse } from "next/server";
import { itemOptions, type ItemOptionRole } from "@/lib/services/items";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  // ?role=bomOutput|bomComponent|sell|purchase narrows the list to items that
  // can play that part (e.g. only products in a BoM's Finished Item picker).
  const role = new URL(req.url).searchParams.get("role");
  return NextResponse.json(
    await itemOptions((role as ItemOptionRole) || undefined),
  );
}
