import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { storageBinFormSchema } from "@/features/storage-bins/schema";
import {
  deleteStorageBin,
  getStorageBinById,
  updateStorageBin,
} from "@/lib/services/storage-bins";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const row = await getStorageBinById(id);
  if (!row)
    return NextResponse.json({ message: "Bin not found" }, { status: 404 });
  return NextResponse.json(row);
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = storageBinFormSchema.parse(await req.json());
    const row = await updateStorageBin(id, values);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    await deleteStorageBin(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
