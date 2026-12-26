import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { itemRequestFormSchema } from "@/features/item-requests/schema";
import { createItemRequest, listItemRequests } from "@/lib/services/item-requests";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const session = await getSession();
  return NextResponse.json(
    await listItemRequests(
      {
        status: sp.get("status") || undefined,
        channel: sp.get("channel") || undefined,
        q: sp.get("q") || undefined,
      },
      session,
    ),
  );
}

export async function POST(req: NextRequest) {
  try {
    const values = itemRequestFormSchema.parse(await req.json());
    const session = await getSession();
    const row = await createItemRequest(values, session?.name);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
