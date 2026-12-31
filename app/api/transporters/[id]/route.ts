import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanWrite } from "@/lib/permissions";
import { transporterSchema } from "@/modules/dms/transporters/schema";
import {
  deleteTransporter,
  getTransporter,
  updateTransporter,
} from "@/lib/services/transporters";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const t = await getTransporter(id);
  if (!t) return NextResponse.json({ message: "Not found" }, { status: 404 });
  return NextResponse.json(t);
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const session = await getSession();
    if (!session || !sessionCanWrite(session, "dms"))
      return NextResponse.json({ message: "Not allowed" }, { status: 403 });
    const { id } = await params;
    const values = transporterSchema.parse(await req.json());
    const t = await updateTransporter(id, values);
    return NextResponse.json(t);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const session = await getSession();
    if (!session || !sessionCanWrite(session, "dms"))
      return NextResponse.json({ message: "Not allowed" }, { status: 403 });
    const { id } = await params;
    await deleteTransporter(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
