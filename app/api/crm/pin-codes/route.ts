import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { z } from "zod";
import { addPinCode, importPinCodes, listPinCodes, removePinCode, requireNetworkRead, setPrimaryPin } from "@/lib/services/crm-geo";

export const dynamic = "force-dynamic";

const addBody = z.object({
  pinCode: z.string().trim().min(1, "PIN code is required"),
  dealerId: z.string().min(1, "Pick a dealer"),
  territoryId: z.string().optional().nullable(),
  isPrimary: z.boolean().optional(),
});

export async function GET() {
  try {
    const s = await getCrmScope();
    requireNetworkRead(s);
    return NextResponse.json(await listPinCodes());
  } catch (e) {
    return errorResponse(e);
  }
}

// { csv } = bulk import "PIN,dealerCode,primary" lines; otherwise one mapping.
export async function POST(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const raw = await req.json();
    if (typeof raw?.csv === "string") {
      const result = await importPinCodes(s, raw.csv);
      return NextResponse.json({ ...result, rows: await listPinCodes() }, { status: 201 });
    }
    await addPinCode(s, addBody.parse(raw));
    return NextResponse.json(await listPinCodes(), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}

// ?id= → make that mapping the PIN's primary dealer.
export async function PATCH(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ message: "id required" }, { status: 400 });
    await setPrimaryPin(s, id);
    return NextResponse.json(await listPinCodes());
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ message: "id required" }, { status: 400 });
    await removePinCode(s, id);
    return NextResponse.json(await listPinCodes());
  } catch (e) {
    return errorResponse(e);
  }
}
