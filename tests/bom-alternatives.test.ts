import { describe, it, expect, beforeEach } from "vitest";
import {
  createBom,
  submitBomForApproval,
  approveBom,
  reviseBom,
  getBom,
} from "@/lib/services/bom";
import { resetDb, makeItem } from "./helpers";

describe("BOM alternatives + subassemblies", () => {
  beforeEach(resetDb);

  it("stores and returns alternative components (deduped, no self)", async () => {
    const fg = await makeItem("FG-A", 0);
    const c1 = await makeItem("C1", 10);
    const alt1 = await makeItem("ALT1", 9);
    const alt2 = await makeItem("ALT2", 11);
    const { id } = await createBom({
      itemId: fg.id,
      quantity: 1,
      remarks: "",
      items: [
        {
          itemId: c1.id,
          qty: 1,
          rate: 10,
          alternativeItemIds: [alt1.id, alt2.id, alt1.id, c1.id],
        },
      ],
    });
    const b = await getBom(id);
    const codes = b!.items[0].alternatives.map((a) => a.itemCode).sort();
    expect(codes).toEqual(["ALT1", "ALT2"]); // deduped, self excluded
  });

  it("carries alternatives through a revision", async () => {
    const fg = await makeItem("FG-R", 0);
    const c1 = await makeItem("CR1", 10);
    const alt = await makeItem("ALTR", 8);
    const { id } = await createBom({
      itemId: fg.id,
      quantity: 1,
      remarks: "",
      items: [{ itemId: c1.id, qty: 1, rate: 10, alternativeItemIds: [alt.id] }],
    });
    const v2 = await reviseBom(id);
    const b2 = await getBom(v2.id);
    expect(b2!.items[0].alternatives.map((a) => a.itemCode)).toEqual(["ALTR"]);
  });

  it("flags a component as a subassembly when it has an approved BOM", async () => {
    const sub = await makeItem("SUB", 0);
    const subComp = await makeItem("SC", 5);
    const subBom = await createBom({
      itemId: sub.id,
      quantity: 1,
      remarks: "",
      items: [{ itemId: subComp.id, qty: 1, rate: 5 }],
    });
    await submitBomForApproval(subBom.id);
    await approveBom(subBom.id);

    const fg = await makeItem("FGX", 0);
    const { id: parentId } = await createBom({
      itemId: fg.id,
      quantity: 1,
      remarks: "",
      items: [{ itemId: sub.id, qty: 1, rate: 0 }],
    });
    const parent = await getBom(parentId);
    expect(parent!.items[0].subBomId).toBe(subBom.id);
  });

  it("no subassembly flag when the component BOM isn't approved yet", async () => {
    const sub = await makeItem("SUB2", 0);
    const sc = await makeItem("SC2", 5);
    await createBom({
      itemId: sub.id,
      quantity: 1,
      remarks: "",
      items: [{ itemId: sc.id, qty: 1, rate: 5 }],
    }); // left as draft (not approved)
    const fg = await makeItem("FGY", 0);
    const { id } = await createBom({
      itemId: fg.id,
      quantity: 1,
      remarks: "",
      items: [{ itemId: sub.id, qty: 1, rate: 0 }],
    });
    const parent = await getBom(id);
    expect(parent!.items[0].subBomId).toBeNull();
  });
});
