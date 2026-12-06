import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { setItemImage } from "@/lib/services/items";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const bodySchema = z.object({ imageUrl: z.string().min(1).nullable() });

// Change just the item's photo — lets staff add / replace an image straight
// from the item page without opening the full edit form.
export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const { imageUrl } = bodySchema.parse(await req.json());
    const item = await setItemImage(id, imageUrl);
    return NextResponse.json(item);
  } catch (e) {
    return errorResponse(e);
  }
}
