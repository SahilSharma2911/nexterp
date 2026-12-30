import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { z } from "zod";
import { createApiKey, listApiKeys, revokeApiKey } from "@/lib/services/crm-public";

export const dynamic = "force-dynamic";

const body = z.object({
  name: z.string().trim().min(1, "Name the key"),
  source: z.string().trim().min(1),
  /** Central only: the dealership whose website this key is for (empty = Seeka central). */
  dealerId: z.string().uuid().optional().nullable().or(z.literal("")),
});

export async function GET() {
  try {
    return NextResponse.json(await listApiKeys(await getCrmScope()));
  } catch (e) {
    return errorResponse(e);
  }
}

// Returns the plain key ONCE.
export async function POST(req: NextRequest) {
  try {
    const s = await getCrmScope();
    return NextResponse.json(await createApiKey(s, body.parse(await req.json())), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ message: "id required" }, { status: 400 });
    await revokeApiKey(s, id);
    return NextResponse.json(await listApiKeys(s));
  } catch (e) {
    return errorResponse(e);
  }
}
