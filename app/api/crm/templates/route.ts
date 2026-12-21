import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { templateSaveSchema } from "@/modules/crm/settings/templates-schema";
import { listMessageTemplates, resetMessageTemplate, saveMessageTemplate } from "@/lib/services/crm-message-templates";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await getCrmScope();
    return NextResponse.json(await listMessageTemplates());
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const s = await getCrmScope();
    await saveMessageTemplate(s, templateSaveSchema.parse(await req.json()));
    return NextResponse.json(await listMessageTemplates());
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const key = req.nextUrl.searchParams.get("key");
    if (!key) return NextResponse.json({ message: "key required" }, { status: 400 });
    await resetMessageTemplate(s, key);
    return NextResponse.json(await listMessageTemplates());
  } catch (e) {
    return errorResponse(e);
  }
}
