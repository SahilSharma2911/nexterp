import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { canWriteServer } from "@/lib/auth";
import {
  getProductComponents,
  saveProductComponents,
} from "@/lib/services/items";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    return NextResponse.json(await getProductComponents(id));
  } catch (e) {
    return errorResponse(e);
  }
}

const bodySchema = z.object({
  components: z.array(
    z.object({ itemId: z.string().min(1), qty: z.number().min(0) }),
  ),
});

export async function PUT(req: NextRequest, { params }: Ctx) {
  try {
    // Mirrors the panel's gate (useCanWrite("manufacturing")): a product's
    // component list pre-fills BoMs, so only manufacturing-writers may change it.
    if (!(await canWriteServer("manufacturing")))
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    const { id } = await params;
    const { components } = bodySchema.parse(await req.json());
    await saveProductComponents(id, components);
    return NextResponse.json(await getProductComponents(id));
  } catch (e) {
    return errorResponse(e);
  }
}
