import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { userUpdateSchema } from "@/features/users/schema";
import { deleteUser, getUserById, updateUser } from "@/lib/services/users";
import { recordAudit } from "@/lib/services/audit-log";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const row = await getUserById(id);
  if (!row)
    return NextResponse.json({ message: "User not found" }, { status: 404 });
  return NextResponse.json(row);
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = userUpdateSchema.parse(await req.json());
    const me = await getSession();

    // Guard: an admin can't lock themselves out.
    if (me && me.id === id && (values.role !== "ADMIN" || values.disabled)) {
      throw new Error("You can't remove your own admin access.");
    }

    const before = await getUserById(id);
    const row = await updateUser(id, values);

    // Audit security-relevant changes to an account.
    if (before && (before.role !== row.role || before.disabled !== row.disabled)) {
      const bits: string[] = [];
      if (before.role !== row.role) bits.push(`role ${before.role}→${row.role}`);
      if (before.disabled !== row.disabled)
        bits.push(row.disabled ? "disabled" : "re-enabled");
      await recordAudit(prisma, {
        entity: "User",
        entityId: id,
        entityLabel: row.email,
        action: row.disabled && before.disabled !== row.disabled ? "DISABLED" : "UPDATED",
        actor: me?.email,
        reason: bits.join(", "),
      });
    }
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const me = await getSession();
    if (me && me.id === id) {
      throw new Error("You can't delete your own account.");
    }
    await deleteUser(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
