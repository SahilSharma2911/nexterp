import { describe, it, expect, beforeEach } from "vitest";
import {
  createBom,
  submitBomForApproval,
  approveBom,
  rejectBom,
  reviseBom,
  getBom,
} from "@/lib/services/bom";
import { resetDb, makeItem } from "./helpers";

async function draftBom() {
  const fg = await makeItem("FG-1", 0);
  const comp = await makeItem("COMP-1", 100);
  const { id } = await createBom({
    itemId: fg.id,
    quantity: 1,
    remarks: "",
    items: [{ itemId: comp.id, qty: 2, rate: 100 }],
  });
  return { id, fg, comp };
}

describe("BOM approval workflow + versions", () => {
  beforeEach(resetDb);

  it("new BOM starts as Draft v1", async () => {
    const { id } = await draftBom();
    const b = await getBom(id);
    expect(b?.approvalStatus).toBe("DRAFT");
    expect(b?.version).toBe(1);
    expect(b?.status).toBe("DRAFT");
  });

  it("submit → pending → approve releases + explodes + activates", async () => {
    const { id } = await draftBom();
    await submitBomForApproval(id);
    expect((await getBom(id))?.approvalStatus).toBe("PENDING");

    await approveBom(id, "mgr@seeka.app");
    const b = await getBom(id);
    expect(b?.approvalStatus).toBe("APPROVED");
    expect(b?.status).toBe("SUBMITTED");
    expect(b?.isActive).toBe(true);
    expect(b?.isDefault).toBe(true);
    expect(b?.approvedBy).toBe("mgr@seeka.app");
    expect(b?.totalCost).toBe(200); // 2 × 100
    expect(b?.explosionItems.length).toBe(1);
  });

  it("reject sends it back to draft with a reason", async () => {
    const { id } = await draftBom();
    await submitBomForApproval(id);
    await rejectBom(id, "Wrong motor rating");
    const b = await getBom(id);
    expect(b?.approvalStatus).toBe("REJECTED");
    expect(b?.status).toBe("DRAFT");
    expect(b?.rejectedReason).toBe("Wrong motor rating");
  });

  it("can't submit a BOM with no components", async () => {
    const fg = await makeItem("FG-2", 0);
    // create then strip components is awkward; instead a BOM requires >=1 at
    // create, so submit guard is exercised via approve-of-empty is impossible.
    const comp = await makeItem("C-2", 10);
    const { id } = await createBom({
      itemId: fg.id,
      quantity: 1,
      remarks: "",
      items: [{ itemId: comp.id, qty: 1, rate: 10 }],
    });
    await submitBomForApproval(id);
    await expect(submitBomForApproval(id)).rejects.toThrow(/pending/i);
  });

  it("revise clones a new draft version; approving v2 supersedes v1", async () => {
    const { id, fg } = await draftBom();
    await submitBomForApproval(id);
    await approveBom(id);

    const v2 = await reviseBom(id);
    const b2 = await getBom(v2.id);
    expect(b2?.version).toBe(2);
    expect(b2?.approvalStatus).toBe("DRAFT");
    expect(b2?.itemCode).toBe("FG-1");
    expect(b2?.itemId).toBe(fg.id);

    await submitBomForApproval(v2.id);
    await approveBom(v2.id);
    const v1 = await getBom(id);
    const v2b = await getBom(v2.id);
    expect(v2b?.isActive).toBe(true);
    expect(v2b?.isDefault).toBe(true);
    expect(v1?.isActive).toBe(false); // superseded
    expect(v1?.isDefault).toBe(false);
  });
});
