import { describe, it, expect, beforeEach } from "vitest";
import {
  effectivePerms,
  saveRoleMatrix,
  getRoleMatrix,
} from "@/lib/services/rbac";
import { createUser } from "@/lib/services/users";
import { prisma } from "@/lib/prisma";
import { AREA_VALUES } from "@/lib/permissions";
import { resetDb } from "./helpers";

describe("editable role matrix (RBAC)", () => {
  beforeEach(resetDb);

  it("ADMIN always has full access", async () => {
    const p = await effectivePerms("ADMIN");
    expect(p.w).toContain("accounts");
    expect(p.w).toContain("dms");
    expect(p.n.length).toBe(AREA_VALUES.length);
  });

  it("falls back to role defaults when nothing is stored", async () => {
    const p = await effectivePerms("BUYING");
    expect(p.w).toEqual(["buying"]); // default write
    expect(p.n.sort()).toEqual(["buying", "stock"]); // default nav
  });

  it("honours a stored override", async () => {
    await saveRoleMatrix([
      { role: "BUYING", area: "selling", canNav: true, canWrite: true, canApprove: false },
    ]);
    const p = await effectivePerms("BUYING");
    expect(p.w).toContain("selling");
    expect(p.n).toContain("selling");

    const m = await getRoleMatrix(true);
    expect(m.BUYING.selling).toEqual({ canNav: true, canWrite: true, canApprove: false });
  });

  it("never stores ADMIN rows (always computed full)", async () => {
    await saveRoleMatrix([
      { role: "ADMIN", area: "stock", canNav: false, canWrite: false, canApprove: false },
    ]);
    const p = await effectivePerms("ADMIN");
    expect(p.w).toContain("stock"); // ignored — admin stays full
  });
});

describe("user onboarding password", () => {
  beforeEach(async () => {
    await resetDb();
    await prisma.user.deleteMany(); // resetDb leaves users; isolate this suite
  });

  it("auto-generates a temp password when left blank", async () => {
    const u = await createUser({
      name: "Blank Pw",
      email: "blank@seeka.test",
      role: "VIEWER",
      disabled: false,
      password: "",
    });
    expect(u.tempPassword).toBeTruthy();
    expect(u.tempPassword!.length).toBeGreaterThanOrEqual(8);
  });

  it("uses the admin-typed password when provided (no temp returned)", async () => {
    const u = await createUser({
      name: "Typed Pw",
      email: "typed@seeka.test",
      role: "VIEWER",
      disabled: false,
      password: "secret123",
    });
    expect(u.tempPassword).toBeUndefined();
  });
});
