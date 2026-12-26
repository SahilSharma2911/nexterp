import { NextResponse, type NextRequest } from "next/server";
import { parseListParams } from "@/lib/api-list";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { itemFormSchema } from "@/features/items/schema";
import { createItem, listItems } from "@/lib/services/items";
import { nextSerialNos } from "@/lib/services/serials";
import { createStockEntry, submitStockEntry } from "@/lib/services/stock-entry";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const params = parseListParams(sp);
  const data = await listItems(params, {
    group: sp.get("group") ?? undefined,
    operationalType: sp.get("operationalType") ?? undefined,
    excludeType: sp.get("excludeType") ?? undefined,
    itemLevel: sp.get("itemLevel") ?? undefined,
  });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  try {
    const values = itemFormSchema.parse(await req.json());
    const session = await getSession();
    const item = await createItem(values, session?.email);

    // Opening stock — post it as an OPENING_STOCK receipt so the ledger, bins,
    // batch and per-unit serials/barcodes are all handled by the stock engine.
    const openQty = values.openingQty ?? 0;
    if (values.isStockItem && values.openingWarehouseId && openQty > 0) {
      let serials = values.hasSerialNo ? (values.openingSerials ?? "").trim() : "";
      // Serial item with no serials entered? Auto-mint one per unit.
      if (values.hasSerialNo && !serials) {
        serials = (await nextSerialNos(item.id, Math.round(openQty))).join("\n");
      }
      const se = await createStockEntry(
        {
          purpose: "MATERIAL_RECEIPT",
          toWarehouseId: values.openingWarehouseId,
          receiptType: "OPENING_STOCK",
          remarks: "Opening stock",
          items: [
            {
              itemId: item.id,
              qty: openQty,
              basicRate: values.openingRate ?? item.valuationRate ?? 0,
              isFinishedItem: false,
              batchNo: values.hasBatchNo ? values.openingBatchNo || undefined : undefined,
              batchExpiry: values.hasBatchNo ? values.openingBatchExpiry || null : null,
              serials: serials || null,
            },
          ],
        },
        session?.email,
      );
      await submitStockEntry(se.id);
    }

    return NextResponse.json(item, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
