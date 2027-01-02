import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import type {
  Item,
  ItemAnalytics,
  ItemFormValues,
  ItemGroupStats,
  ItemListItem,
  StockSplit,
  StockLocation,
} from "@/features/items/schema";
import { emptyStockSplit, emptyStockLocation } from "@/features/items/schema";
import { classifyWarehouse } from "@/features/warehouses/schema";
import type {
  ItemImportRow,
  ItemImportResult,
} from "@/features/items/bulk-schema";
import {
  COMMON_ITEM_GROUPS,
  UNCLASSIFIED_LABEL,
} from "@/features/items/item-groups";

// Management insights for the Items list header.
// Stats for one item group — powers the Spare Parts / Accessories modules.
export async function itemGroupStats(group: string): Promise<ItemGroupStats> {
  const items = await prisma.item.findMany({
    where: { itemGroup: { equals: group, mode: "insensitive" }, disabled: false },
    select: { id: true, reorderLevel: true },
  });
  const ids = items.map((i) => i.id);
  const bins = ids.length
    ? await prisma.bin.groupBy({
        by: ["itemId"],
        // Company stock only — dealer-held stock is out of the company figures.
        where: { itemId: { in: ids }, warehouse: { dealerId: null } },
        _sum: { actualQty: true, stockValue: true },
      })
    : [];
  const onHand = new Map(bins.map((b) => [b.itemId, b._sum.actualQty ?? 0]));
  const stockValue = bins.reduce(
    (s, b) => s + Number(b._sum.stockValue ?? 0),
    0,
  );
  return {
    total: items.length,
    inStock: items.filter((i) => (onHand.get(i.id) ?? 0) > 0).length,
    lowStock: items.filter(
      (i) => i.reorderLevel > 0 && (onHand.get(i.id) ?? 0) < i.reorderLevel,
    ).length,
    stockValue,
  };
}

export async function itemAnalytics(
  opts?: { operationalType?: string },
): Promise<ItemAnalytics> {
  // Same analytics, optionally scoped to one lens (e.g. FINISHED_GOOD for the
  // Products page) so the cards/chart count only those items + their stock.
  const itemWhere = opts?.operationalType
    ? { operationalType: opts.operationalType as never }
    : {};
  // Company stock only — exclude dealer-held stock from the headline counts.
  const binWhere: Prisma.BinWhereInput = {
    warehouse: { dealerId: null },
    ...(opts?.operationalType
      ? { item: { operationalType: opts.operationalType as never } }
      : {}),
  };
  const [allItems, stockVal, binSums] = await Promise.all([
    prisma.item.findMany({
      where: itemWhere,
      select: {
        id: true,
        itemGroup: true,
        isStockItem: true,
        disabled: true,
        reorderLevel: true,
      },
    }),
    // Valuation of what is physically on hand across every warehouse.
    prisma.bin.aggregate({ _sum: { stockValue: true }, where: binWhere }),
    prisma.bin.groupBy({
      by: ["itemId"],
      _sum: { actualQty: true },
      where: binWhere,
    }),
  ]);

  const onHand = new Map(
    binSums.map((b) => [b.itemId, b._sum.actualQty ?? 0]),
  );
  const active = allItems.filter((it) => !it.disabled);
  // "Stock items" are the active items whose quantity is tracked in inventory
  // (Item.isStockItem); services / non-stock items are catalogued but carry no
  // stock. Of those, "in stock" have a positive on-hand balance somewhere.
  const stock = active.filter((it) => it.isStockItem);
  const lowStock = stock.filter(
    (it) => it.reorderLevel > 0 && (onHand.get(it.id) ?? 0) < it.reorderLevel,
  ).length;

  const counts = new Map<string, number>();
  for (const it of active) {
    // Same rule as the list filter: only empty counts as unclassified.
    const name = it.itemGroup || UNCLASSIFIED_LABEL;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const byGroup = [...counts]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  return {
    total: allItems.length,
    active: active.length,
    disabled: allItems.length - active.length,
    stockItems: stock.length,
    nonStock: active.length - stock.length,
    inStock: stock.filter((it) => (onHand.get(it.id) ?? 0) > 0).length,
    lowStock,
    stockValue: Number(stockVal._sum.stockValue ?? 0),
    unclassified: counts.get(UNCLASSIFIED_LABEL) ?? 0,
    byGroup,
  };
}

// Business logic for the Item master. Pure functions reused by the route
// handlers (and anything else) — no next/cache, no HTTP concerns here.

const SORTABLE = [
  "itemCode",
  "itemName",
  "itemGroup",
  "brand",
  "valuationRate",
  "createdAt",
] as const;

const itemInclude = {
  specifications: { orderBy: { sortOrder: "asc" } },
  variantAttributes: { orderBy: { sortOrder: "asc" } },
  itemUoms: { orderBy: { uom: "asc" } },
  variantOf: { select: { itemCode: true, itemName: true } },
  variants: {
    orderBy: { itemCode: "asc" },
    select: { id: true, itemCode: true, itemName: true },
  },
  // The central master a product-level item derives from.
  centralItem: { select: { id: true, itemCode: true, itemName: true } },
  // Finished Products a product-level item is associated with (m2m).
  associatedProducts: {
    orderBy: { itemCode: "asc" },
    select: { id: true, itemCode: true, itemName: true },
  },
  // The reverse side — a Product's associated items (product-level or central).
  productLevelItems: {
    orderBy: { itemCode: "asc" },
    select: { id: true, itemCode: true, itemName: true, itemLevel: true },
  },
  storageBin: {
    select: {
      id: true,
      code: true,
      rack: { select: { code: true, name: true } },
      warehouse: { select: { warehouseName: true } },
    },
  },
  defaultWarehouse: { select: { warehouseName: true } },
} satisfies Prisma.ItemInclude;

type ItemRow = Prisma.ItemGetPayload<{ include: typeof itemInclude }>;

function toListItem(
  r: Prisma.ItemGetPayload<object>,
  onHand = 0,
  stock: StockSplit = emptyStockSplit,
  location: StockLocation = emptyStockLocation,
  producedQty = 0,
): ItemListItem {
  return {
    id: r.id,
    itemCode: r.itemCode,
    itemName: r.itemName,
    itemGroup: r.itemGroup,
    brand: r.brand,
    stockUom: r.stockUom,
    isStockItem: r.isStockItem,
    valuationRate: Number(r.valuationRate),
    dealerPrice: Number(r.dealerPrice),
    customerPrice: Number(r.customerPrice),
    onHand,
    stock,
    location,
    producedQty,
    disabled: r.disabled,
    hasVariants: r.hasVariants,
    isVariant: r.variantOfId != null,
    hasSerialNo: r.hasSerialNo,
    hasBatchNo: r.hasBatchNo,
    imageUrl: r.imageUrl,
  };
}

function toItem(r: ItemRow): Item {
  return {
    id: r.id,
    itemCode: r.itemCode,
    itemName: r.itemName,
    description: r.description,
    itemGroup: r.itemGroup,
    operationalType: r.operationalType,
    manufacturer: r.manufacturer,
    modelNo: r.modelNo,
    rtoRequired: r.rtoRequired,
    lifecycleStatus: r.lifecycleStatus,
    canPurchase: r.canPurchase,
    canManufacture: r.canManufacture,
    canSell: r.canSell,
    canConsume: r.canConsume,
    canBeBomComponent: r.canBeBomComponent,
    canBeBomOutput: r.canBeBomOutput,
    canBeSparePart: r.canBeSparePart,
    canBeAccessory: r.canBeAccessory,
    brand: r.brand,
    barcode: r.barcode,
    taxCode: r.taxCode,
    storageBinId: r.storageBinId,
    storageLocation: r.storageBin
      ? [
          r.storageBin.warehouse?.warehouseName,
          r.storageBin.rack?.code,
          r.storageBin.code,
        ]
          .filter(Boolean)
          .join(" · ")
      : null,
    defaultWarehouseId: r.defaultWarehouseId,
    defaultWarehouseName: r.defaultWarehouse?.warehouseName ?? null,
    stockUom: r.stockUom,
    isStockItem: r.isStockItem,
    hasSerialNo: r.hasSerialNo,
    hasBatchNo: r.hasBatchNo,
    shelfLifeDays: r.shelfLifeDays,
    requireExpiry: r.requireExpiry,
    serialPrefix: r.serialPrefix,
    valuationRate: Number(r.valuationRate),
    salesRate: Number(r.salesRate),
    dealerPrice: Number(r.dealerPrice),
    customerPrice: Number(r.customerPrice),
    reorderLevel: r.reorderLevel,
    imageUrl: r.imageUrl,
    disabled: r.disabled,
    createdBy: r.createdBy,
    createdAt: r.createdAt.toISOString(),
    hasVariants: r.hasVariants,
    variantOfId: r.variantOfId,
    variantOfCode: r.variantOf?.itemCode ?? null,
    variantOfName: r.variantOf?.itemName ?? null,
    itemLevel: r.itemLevel,
    centralItemId: r.centralItemId,
    centralItemCode: r.centralItem?.itemCode ?? null,
    centralItemName: r.centralItem?.itemName ?? null,
    productIds: (r.associatedProducts ?? []).map((p) => p.id),
    associatedProducts: (r.associatedProducts ?? []).map((p) => ({
      id: p.id,
      itemCode: p.itemCode,
      itemName: p.itemName,
    })),
    associatedItemIds: (r.productLevelItems ?? []).map((p) => p.id),
    associatedItems: (r.productLevelItems ?? []).map((p) => ({
      id: p.id,
      itemCode: p.itemCode,
      itemName: p.itemName,
      itemLevel: p.itemLevel,
    })),
    specifications: r.specifications.map((s) => ({
      label: s.label,
      value: s.value,
    })),
    variantAttributes: r.variantAttributes.map((a) => ({
      attribute: a.attribute,
      values: a.values,
    })),
    itemUoms: r.itemUoms.map((u) => ({
      uom: u.uom,
      conversionFactor: u.conversionFactor,
      isPurchase: u.isPurchase,
      isSale: u.isSale,
    })),
    variants: r.variants.map((v) => ({
      id: v.id,
      itemCode: v.itemCode,
      itemName: v.itemName,
    })),
  };
}

// Scalar columns only (child rows handled separately).
function toScalarData(v: ItemFormValues) {
  return {
    itemCode: v.itemCode.trim(),
    itemName: v.itemName.trim(),
    description: v.description?.trim() || null,
    itemGroup: v.itemGroup?.trim() || null,
    operationalType: v.operationalType ?? null,
    manufacturer: v.manufacturer?.trim() || null,
    modelNo: v.modelNo?.trim() || null,
    rtoRequired: v.rtoRequired,
    lifecycleStatus: v.lifecycleStatus,
    canPurchase: v.canPurchase,
    canManufacture: v.canManufacture,
    canSell: v.canSell,
    canConsume: v.canConsume,
    canBeBomComponent: v.canBeBomComponent,
    canBeBomOutput: v.canBeBomOutput,
    canBeSparePart: v.canBeSparePart,
    canBeAccessory: v.canBeAccessory,
    brand: v.brand?.trim() || null,
    barcode: v.barcode?.trim() || null,
    taxCode: v.taxCode?.trim() || null,
    storageBinId: v.storageBinId?.trim() || null,
    defaultWarehouseId: v.defaultWarehouseId?.trim() || null,
    stockUom: v.stockUom.trim() || "Nos",
    isStockItem: v.isStockItem,
    hasSerialNo: v.hasSerialNo,
    hasBatchNo: v.hasBatchNo,
    shelfLifeDays: v.hasBatchNo ? (v.shelfLifeDays ?? null) : null,
    requireExpiry: v.hasBatchNo ? v.requireExpiry : false,
    serialPrefix: v.hasSerialNo ? (v.serialPrefix?.trim() || null) : null,
    valuationRate: v.valuationRate ?? 0,
    salesRate: v.salesRate ?? 0,
    dealerPrice: v.dealerPrice ?? 0,
    customerPrice: v.customerPrice ?? 0,
    reorderLevel: v.reorderLevel ?? 0,
    imageUrl: v.imageUrl?.trim() || null,
    disabled: v.disabled,
    hasVariants: v.hasVariants,
    // Catalogue tier + central link. The many-to-many product association is
    // applied separately (connect/set). A central item clears the central link.
    itemLevel: v.itemLevel ?? "CENTRAL",
    centralItemId: v.itemLevel === "PRODUCT" ? (v.centralItemId?.trim() || null) : null,
  };
}

function specCreate(v: ItemFormValues) {
  return v.specifications
    .filter((s) => s.label.trim())
    .map((s, i) => ({
      label: s.label.trim(),
      value: s.value.trim(),
      sortOrder: i,
    }));
}

function variantAttrCreate(v: ItemFormValues) {
  if (!v.hasVariants) return [];
  return v.variantAttributes
    .filter((a) => a.attribute.trim() && a.values.trim())
    .map((a, i) => ({
      attribute: a.attribute.trim(),
      values: a.values.trim(),
      sortOrder: i,
    }));
}

function uomCreate(v: ItemFormValues) {
  return (v.itemUoms ?? [])
    .filter((u) => u.uom.trim() && u.uom.trim() !== v.stockUom.trim())
    .map((u) => ({
      uom: u.uom.trim(),
      conversionFactor: u.conversionFactor > 0 ? u.conversionFactor : 1,
      isPurchase: u.isPurchase,
      isSale: u.isSale,
    }));
}

export async function listItems(
  p: ListParams,
  filters: {
    group?: string;
    operationalType?: string;
    excludeType?: string;
    itemLevel?: string;
  } = {},
): Promise<ListResponse<ItemListItem>> {
  const and: Prisma.ItemWhereInput[] = [];
  // Catalogue tier: Central Items vs Product-level Items.
  if (filters.itemLevel)
    and.push({ itemLevel: filters.itemLevel as never });
  if (p.search)
    and.push({
      OR: [
        { itemCode: { contains: p.search, mode: "insensitive" } },
        { itemName: { contains: p.search, mode: "insensitive" } },
        { itemGroup: { contains: p.search, mode: "insensitive" } },
        { brand: { contains: p.search, mode: "insensitive" } },
        { barcode: { contains: p.search, mode: "insensitive" } },
        { storageBin: { code: { contains: p.search, mode: "insensitive" } } },
      ],
    });
  if (filters.group === UNCLASSIFIED_LABEL)
    and.push({ OR: [{ itemGroup: null }, { itemGroup: "" }] });
  else if (filters.group)
    and.push({ itemGroup: { equals: filters.group, mode: "insensitive" } });
  // Products ↔ parts split: a finished product is an Item with operationalType
  // FINISHED_GOOD. The Products page locks to it; the Items page excludes it.
  if (filters.operationalType)
    and.push({ operationalType: filters.operationalType as never });
  if (filters.excludeType)
    and.push({
      OR: [
        { operationalType: null },
        { operationalType: { not: filters.excludeType as never } },
      ],
    });
  const where: Prisma.ItemWhereInput = and.length ? { AND: and } : {};
  const orderBy = parseSort(p.sort, SORTABLE, { itemCode: "asc" });

  const [rows, total] = await Promise.all([
    prisma.item.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
    }),
    prisma.item.count({ where }),
  ]);

  // On-hand qty and its bifurcation per item on this page (MoM #3), summed
  // across all bins/warehouses. available = on-hand − reserved − held; the
  // reserved/held totals are then split by purpose / status.
  const ids = rows.map((r) => r.id);
  const [binRows, reservations, holds] = ids.length
    ? await Promise.all([
        // Bins with their warehouse class so we can split company on-hand into
        // manufacturing vs stock and keep dealer-held stock out of the total.
        prisma.bin.findMany({
          where: { itemId: { in: ids } },
          select: {
            itemId: true,
            actualQty: true,
            reservedQty: true,
            heldQty: true,
            warehouse: { select: { warehouseType: true, dealerId: true } },
          },
        }),
        prisma.stockReservation.groupBy({
          by: ["itemId", "referenceType"],
          where: { itemId: { in: ids }, status: "ACTIVE" },
          _sum: { qty: true },
        }),
        prisma.stockHold.groupBy({
          by: ["itemId", "status"],
          where: { itemId: { in: ids }, qty: { gt: 0 } },
          _sum: { qty: true },
        }),
      ])
    : [[], [], []];

  // Cumulative work-order output per item (products built from a BoM). Only
  // production items have rows here, so non-products naturally come out 0.
  const producedRows = ids.length
    ? await prisma.workOrder.groupBy({
        by: ["productionItemId"],
        where: { productionItemId: { in: ids } },
        _sum: { producedQty: true },
      })
    : [];
  const producedBy = new Map(
    producedRows.map((w) => [w.productionItemId, w._sum.producedQty ?? 0]),
  );

  // Roll bins up per item. Company on-hand (actualQty / reserved / held) counts
  // only non-dealer bins; dealer bins go to atDealers (out of the company total).
  type BinAgg = {
    actualQty: number;
    reservedQty: number;
    heldQty: number;
    manufacturing: number;
    inStock: number;
    atDealers: number;
  };
  const binBy = new Map<string, BinAgg>();
  for (const b of binRows) {
    const e =
      binBy.get(b.itemId) ??
      { actualQty: 0, reservedQty: 0, heldQty: 0, manufacturing: 0, inStock: 0, atDealers: 0 };
    const cls = classifyWarehouse(b.warehouse.warehouseType, b.warehouse.dealerId);
    if (cls === "dealer") {
      e.atDealers += b.actualQty;
    } else if (cls === "manufacturing") {
      // In a production team's store — on-hand, but not sellable by the stock
      // team (no reserved/held counted toward "available").
      e.actualQty += b.actualQty;
      e.manufacturing += b.actualQty;
    } else {
      e.actualQty += b.actualQty;
      e.inStock += b.actualQty;
      e.reservedQty += b.reservedQty;
      e.heldQty += b.heldQty;
    }
    binBy.set(b.itemId, e);
  }
  // Reserved qty per item, split into production (work orders) and sale.
  const SALE_REFS = new Set(["Dealer Request", "Sales Order", "Independent Customer"]);
  const resBy = new Map<string, { production: number; sale: number }>();
  for (const r of reservations) {
    const e = resBy.get(r.itemId) ?? { production: 0, sale: 0 };
    const q = r._sum.qty ?? 0;
    if (r.referenceType === "Work Order") e.production += q;
    else if (r.referenceType && SALE_REFS.has(r.referenceType)) e.sale += q;
    resBy.set(r.itemId, e);
  }
  // Held qty per item, with DAMAGED pulled out from the rest (QI / blocked).
  const damagedBy = new Map<string, number>();
  for (const h of holds)
    if (h.status === "DAMAGED")
      damagedBy.set(h.itemId, (damagedBy.get(h.itemId) ?? 0) + (h._sum.qty ?? 0));

  const r6 = (n: number) => Math.round(n * 1e6) / 1e6;
  const splitOf = (
    id: string,
  ): { onHand: number; stock: StockSplit; location: StockLocation } => {
    const b = binBy.get(id);
    const onHand = b?.actualQty ?? 0; // total company on-hand (mfg + stock)
    const inStock = b?.inStock ?? 0; // only the stock team's sellable pool
    const reserved = b?.reservedQty ?? 0;
    const held = b?.heldQty ?? 0;
    const production = resBy.get(id)?.production ?? 0;
    const sale = resBy.get(id)?.sale ?? 0;
    const damaged = damagedBy.get(id) ?? 0;
    return {
      onHand,
      stock: {
        // Free to sell / allocate = sellable stock minus reserved / held there.
        // Manufacturing-held stock is excluded (it's the production team's).
        available: Math.max(0, r6(inStock - reserved - held)),
        production,
        sale,
        otherReserved: Math.max(0, r6(reserved - production - sale)),
        onHold: Math.max(0, r6(held - damaged)),
        damaged,
      },
      location: {
        manufacturing: r6(b?.manufacturing ?? 0),
        inStock: r6(b?.inStock ?? 0),
        atDealers: r6(b?.atDealers ?? 0),
      },
    };
  };

  return {
    rows: rows.map((r) => {
      const s = splitOf(r.id);
      return toListItem(r, s.onHand, s.stock, s.location, producedBy.get(r.id) ?? 0);
    }),
    total,
    page: p.page,
    limit: p.limit,
  };
}

// A picker's "role" narrows the options to items that can actually play that
// part — so a BoM's Finished Item list shows only products (BoM outputs), the
// component list only BoM components, sales docs only sellable items, etc.
// Mirrors the server-side guards (assertBomItemsAllowed / party-guards) so the
// UI never offers a choice the backend would reject.
export type ItemOptionRole =
  | "product"
  | "finishedGood"
  | "bomComponent"
  | "sell"
  | "purchase"
  | "accessory"
  | "central"
  | "productLevel";

export async function itemOptions(role?: ItemOptionRole) {
  const where: Prisma.ItemWhereInput = {
    disabled: false,
    isStockItem: true,
    hasVariants: false,
  };
  // "product" = a finished good (what a BoM builds / what you sell as a complete
  // unit). It's the same marker the Products page and item form use, so every
  // product-scoped picker stays in sync with /stock/products.
  if (role === "product") where.operationalType = "FINISHED_GOOD";
  // "finishedGood" = an item actually produced by manufacturing — i.e. it has a
  // (non-cancelled) BoM. This is what a vehicle unit is allocated from.
  else if (role === "finishedGood")
    where.boms = { some: { status: { not: "CANCELLED" } } };
  else if (role === "bomComponent") where.canBeBomComponent = true;
  else if (role === "sell") where.canSell = true;
  else if (role === "purchase") where.canPurchase = true;
  else if (role === "accessory") where.canBeAccessory = true;
  // "central" = a master/central-tier item, to attach a product-level item to.
  else if (role === "central") where.itemLevel = "CENTRAL";
  // "productLevel" = a product-tier item, to attach to a finished Product.
  else if (role === "productLevel") where.itemLevel = "PRODUCT";

  const rows = await prisma.item.findMany({
    where,
    orderBy: { itemCode: "asc" },
    select: {
      id: true,
      itemCode: true,
      itemName: true,
      stockUom: true,
      valuationRate: true,
      salesRate: true,
      dealerPrice: true,
      customerPrice: true,
      imageUrl: true,
      defaultWarehouseId: true,
      barcode: true,
      hasBatchNo: true,
      hasSerialNo: true,
      rtoRequired: true,
      itemLevel: true,
    },
  });
  // On-hand per item so the Stock Entry form can tell whether the tracking mode
  // is still changeable (no stock yet) or locked (stock exists).
  const stocked = await prisma.bin.groupBy({
    by: ["itemId"],
    where: { itemId: { in: rows.map((r) => r.id) } },
    _sum: { actualQty: true },
  });
  const onHand = new Map(stocked.map((b) => [b.itemId, b._sum.actualQty ?? 0]));
  return rows.map((r) => ({
    id: r.id,
    itemCode: r.itemCode,
    itemName: r.itemName,
    stockUom: r.stockUom,
    valuationRate: Number(r.valuationRate),
    salesRate: Number(r.salesRate),
    dealerPrice: Number(r.dealerPrice),
    customerPrice: Number(r.customerPrice),
    imageUrl: r.imageUrl,
    defaultWarehouseId: r.defaultWarehouseId,
    barcode: r.barcode,
    hasBatchNo: r.hasBatchNo,
    hasSerialNo: r.hasSerialNo,
    rtoRequired: r.rtoRequired,
    itemLevel: r.itemLevel,
    hasStock: (onHand.get(r.id) ?? 0) > 1e-9,
    onHand: Number(onHand.get(r.id) ?? 0),
  }));
}

// Finished Products that use a given item in their associated-components list —
// the reverse of getProductComponents, for a product-level item's detail page.
export async function getProductsUsingItem(
  itemId: string,
): Promise<{ id: string; itemCode: string; itemName: string; qty: number }[]> {
  const rows = await prisma.productComponent.findMany({
    where: { itemId },
    include: { product: { select: { id: true, itemCode: true, itemName: true } } },
    orderBy: { product: { itemCode: "asc" } },
  });
  return rows.map((r) => ({
    id: r.product.id,
    itemCode: r.product.itemCode,
    itemName: r.product.itemName,
    qty: r.qty,
  }));
}

// Set an item's tracking mode (None / Batch / Serial) — used from the Stock
// Entry line so you can decide at first receipt. Guarded: only while the item
// has no stock on hand, so existing units are never orphaned on the old scheme.
export async function setItemTracking(
  id: string,
  mode: "NONE" | "BATCH" | "SERIAL",
): Promise<{ ok: true }> {
  const item = await prisma.item.findUnique({
    where: { id },
    select: { id: true, isStockItem: true },
  });
  if (!item) throw new Error("Item not found");
  if (!item.isStockItem) throw new Error("This item isn't stock-tracked");
  const bin = await prisma.bin.aggregate({
    where: { itemId: id },
    _sum: { actualQty: true },
  });
  if ((bin._sum.actualQty ?? 0) > 1e-9)
    throw new Error(
      "This item already has stock — change its tracking on the item page (it only affects future receipts).",
    );
  await prisma.item.update({
    where: { id },
    data: { hasBatchNo: mode === "BATCH", hasSerialNo: mode === "SERIAL" },
  });
  return { ok: true };
}

// Barcode (or item-code) lookup — powers the scan-to-add flows across the app.
export async function itemByBarcode(code: string) {
  const c = code.trim();
  if (!c) return null;
  const r = await prisma.item.findFirst({
    where: {
      disabled: false,
      OR: [{ barcode: c }, { itemCode: { equals: c, mode: "insensitive" } }],
    },
    select: {
      id: true,
      itemCode: true,
      itemName: true,
      stockUom: true,
      valuationRate: true,
      barcode: true,
    },
  });
  return r
    ? {
        id: r.id,
        itemCode: r.itemCode,
        itemName: r.itemName,
        stockUom: r.stockUom,
        valuationRate: Number(r.valuationRate),
        barcode: r.barcode,
      }
    : null;
}

export async function getItemById(id: string): Promise<Item | null> {
  const r = await prisma.item.findUnique({ where: { id }, include: itemInclude });
  return r ? toItem(r) : null;
}

// Next free auto SKU like ITEM-00042 (used when no code is given).
async function nextItemCode(): Promise<string> {
  // Seed from the highest existing ITEM-##### suffix (count() would collide
  // after deletions). Still loops to the next free code to be safe.
  const rows = await prisma.item.findMany({
    where: { itemCode: { startsWith: "ITEM-" } },
    select: { itemCode: true },
  });
  let max = 0;
  for (const r of rows) {
    const m = /^ITEM-(\d+)$/.exec(r.itemCode);
    if (m) max = Math.max(max, Number(m[1]));
  }
  let n = max + 1;
  for (let i = 0; i < 100000; i++) {
    const code = `ITEM-${String(n).padStart(5, "0")}`;
    const exists = await prisma.item.findUnique({ where: { itemCode: code } });
    if (!exists) return code;
    n++;
  }
  throw new Error("Could not allocate an item code");
}

export async function createItem(
  values: ItemFormValues,
  by?: string | null,
): Promise<Item> {
  let code = values.itemCode.trim();
  if (!code) {
    code = await nextItemCode();
  } else {
    const dupe = await prisma.item.findUnique({ where: { itemCode: code } });
    if (dupe) throw new Error(`Item Code "${code}" already exists`);
  }
  const r = await prisma.item.create({
    data: {
      ...toScalarData(values),
      itemCode: code,
      createdBy: by ?? null,
      specifications: { create: specCreate(values) },
      variantAttributes: { create: variantAttrCreate(values) },
      itemUoms: { create: uomCreate(values) },
    },
    include: itemInclude,
  });
  return toItem(r);
}

// Photo-only update (from the item detail page).
export async function setItemImage(
  id: string,
  imageUrl: string | null,
): Promise<Item> {
  const r = await prisma.item.update({
    where: { id },
    data: { imageUrl },
    include: itemInclude,
  });
  return toItem(r);
}

// Lightweight "quick edit" — just the few safe basics (name, selling price,
// model no, HSN). Unlike updateItem it does NOT touch specs/uoms/variants or
// the governance-frozen fields (code/UOM/batch/serial), so it's safe to call
// from an inline dialog without re-sending the whole item form.
export async function updateItemBasics(
  id: string,
  v: {
    itemName: string;
    salesRate?: number | null;
    modelNo?: string | null;
    taxCode?: string | null;
  },
): Promise<{ id: string }> {
  const name = v.itemName.trim();
  if (!name) throw new Error("Item name is required");
  await prisma.item.update({
    where: { id },
    data: {
      itemName: name,
      ...(v.salesRate != null ? { salesRate: v.salesRate } : {}),
      modelNo: v.modelNo?.trim() || null,
      taxCode: v.taxCode?.trim() || null,
    },
  });
  return { id };
}

export async function updateItem(
  id: string,
  values: ItemFormValues,
): Promise<Item> {
  const existing = await prisma.item.findUnique({ where: { id } });
  if (!existing) throw new Error("Item not found");
  // Blank keeps the existing code (don't wipe it on edit).
  const code = values.itemCode.trim() || existing.itemCode;
  if (code !== existing.itemCode) {
    const dupe = await prisma.item.findUnique({ where: { itemCode: code } });
    if (dupe) throw new Error(`Item Code "${code}" already exists`);
  }

  // Governance (PRD §4.3): once an item has posted stock movements, its code,
  // stock UOM and batch/serial policy are frozen — changing them would corrupt
  // historical transactions.
  const codeChanged = code !== existing.itemCode;
  const uomChanged = values.stockUom.trim() !== existing.stockUom;
  const batchChanged = values.hasBatchNo !== existing.hasBatchNo;
  const serialChanged = values.hasSerialNo !== existing.hasSerialNo;
  if (codeChanged || uomChanged || batchChanged || serialChanged) {
    const posted = await prisma.stockLedgerEntry.count({ where: { itemId: id } });
    if (posted > 0)
      throw new Error(
        "This item has posted stock transactions — its code, stock UOM and batch/serial tracking can't be changed.",
      );
  }
  const r = await prisma.$transaction(async (tx) => {
    await tx.itemSpecification.deleteMany({ where: { itemId: id } });
    await tx.itemVariantAttribute.deleteMany({ where: { itemId: id } });
    await tx.itemUom.deleteMany({ where: { itemId: id } });
    return tx.item.update({
      where: { id },
      data: {
        ...toScalarData(values),
        itemCode: code,
        specifications: { create: specCreate(values) },
        variantAttributes: { create: variantAttrCreate(values) },
        itemUoms: { create: uomCreate(values) },
      },
      include: itemInclude,
    });
  });
  return toItem(r);
}

export async function deleteItem(id: string): Promise<void> {
  try {
    await prisma.item.delete({ where: { id } });
  } catch {
    throw new Error(
      "Can't delete — this item is used in transactions. Disable it instead.",
    );
  }
}

// Bulk import — upsert by itemCode (duplicate detection). Unknown classifications
// are rejected per-row; failures are collected, not fatal to the batch.
export async function bulkImportItems(
  rows: ItemImportRow[],
): Promise<ItemImportResult> {
  let created = 0;
  let updated = 0;
  const errors: string[] = [];

  for (const r of rows) {
    const code = r.itemCode.trim();
    try {
      // Match classification case-insensitively, store the canonical value.
      const clsInput = r.classification?.trim() || "";
      let cls: string | null = null;
      if (clsInput) {
        const match = COMMON_ITEM_GROUPS.find(
          (g) => g.toLowerCase() === clsInput.toLowerCase(),
        );
        if (!match) throw new Error(`unknown classification "${clsInput}"`);
        cls = match;
      }
      const data = {
        itemName: r.itemName.trim(),
        itemGroup: cls,
        brand: r.brand?.trim() || null,
        stockUom: r.uom?.trim() || "Nos",
        taxCode: r.hsnCode?.trim() || null,
        valuationRate: r.valuationRate ?? 0,
        salesRate: r.salesRate ?? 0,
        reorderLevel: r.reorderLevel ?? 0,
        isStockItem: r.isStockItem ?? true,
        hasBatchNo: r.hasBatchNo ?? false,
        hasSerialNo: r.hasSerialNo ?? false,
      };
      const existing = await prisma.item.findUnique({
        where: { itemCode: code },
        select: { id: true },
      });
      if (existing) {
        await prisma.item.update({ where: { itemCode: code }, data });
        updated++;
      } else {
        await prisma.item.create({ data: { itemCode: code, ...data } });
        created++;
      }
    } catch (e) {
      errors.push(`${code}: ${e instanceof Error ? e.message : "failed"}`);
    }
  }
  return { created, updated, errors };
}

// Export every item as a CSV string (columns match the import template).
export async function exportItemsCsv(): Promise<string> {
  const rows = await prisma.item.findMany({ orderBy: { itemCode: "asc" } });
  const header =
    "item_code,item_name,classification,brand,uom,hsn_code,valuation_rate,sales_rate,reorder_level,is_stock_item,has_batch,has_serial";
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = rows.map((r) =>
    [
      r.itemCode,
      r.itemName,
      r.itemGroup ?? "",
      r.brand ?? "",
      r.stockUom,
      r.taxCode ?? "",
      Number(r.valuationRate),
      Number(r.salesRate),
      r.reorderLevel,
      r.isStockItem ? "yes" : "no",
      r.hasBatchNo ? "yes" : "no",
      r.hasSerialNo ? "yes" : "no",
    ]
      .map(esc)
      .join(","),
  );
  return [header, ...lines].join("\n");
}

const slug = (s: string) =>
  s
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// Cartesian product of the template's variant attributes.
function cartesian(lists: string[][]): string[][] {
  return lists.reduce<string[][]>(
    (acc, list) => acc.flatMap((combo) => list.map((v) => [...combo, v])),
    [[]],
  );
}

export async function generateVariants(
  templateId: string,
): Promise<{ created: number; skipped: number }> {
  const template = await prisma.item.findUnique({
    where: { id: templateId },
    include: { variantAttributes: { orderBy: { sortOrder: "asc" } } },
  });
  if (!template) throw new Error("Item not found");
  if (!template.hasVariants)
    throw new Error("This item is not a variant template");
  const attrs = template.variantAttributes
    .map((a) => ({
      attribute: a.attribute.trim(),
      values: a.values
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean),
    }))
    .filter((a) => a.attribute && a.values.length);
  if (!attrs.length)
    throw new Error("Add at least one variant attribute with values first");

  const combos = cartesian(attrs.map((a) => a.values));
  let created = 0;
  let skipped = 0;

  for (const combo of combos) {
    const suffix = combo.map(slug).join("-");
    const itemCode = `${template.itemCode}-${suffix}`;
    const exists = await prisma.item.findUnique({ where: { itemCode } });
    if (exists) {
      skipped++;
      continue;
    }
    const labelPairs = attrs.map((a, i) => ({
      label: a.attribute,
      value: combo[i],
      sortOrder: i,
    }));
    await prisma.item.create({
      data: {
        itemCode,
        itemName: `${template.itemName} (${combo.join(", ")})`,
        description: template.description,
        itemGroup: template.itemGroup,
        brand: template.brand,
        taxCode: template.taxCode,
        stockUom: template.stockUom,
        isStockItem: true,
        hasSerialNo: template.hasSerialNo,
        hasBatchNo: template.hasBatchNo,
        valuationRate: template.valuationRate,
        salesRate: template.salesRate,
        dealerPrice: template.dealerPrice,
        customerPrice: template.customerPrice,
        reorderLevel: template.reorderLevel,
        hasVariants: false,
        variantOfId: template.id,
        specifications: { create: labelPairs },
      },
    });
    created++;
  }

  return { created, skipped };
}

export type ItemStockRow = {
  warehouseId: string;
  warehouse: string;
  warehouseClass: "dealer" | "manufacturing" | "stock";
  departmentName: string | null; // the owning production team, for manufacturing stores
  onHand: number;
  reserved: number;
  held: number;
  available: number;
  ordered: number;
  projected: number;
  valuationRate: number;
  stockValue: number;
};

export type ItemProductionTeamRow = {
  teamId: string | null;
  teamName: string;
  storeId: string;
  storeName: string;
  onHand: number;
  value: number;
};

// Which production teams currently hold this item — i.e. how much of it has been
// allocated to production. One row per production store (a WIP warehouse) that
// has it, labelled with the owning team (department).
export async function itemProductionTeams(
  itemId: string,
): Promise<ItemProductionTeamRow[]> {
  const bins = await prisma.bin.findMany({
    where: {
      itemId,
      warehouse: { warehouseType: { in: ["Work In Progress", "WIP"] } },
    },
    include: {
      warehouse: {
        select: {
          id: true,
          warehouseName: true,
          departments: { select: { id: true, name: true }, take: 1 },
        },
      },
    },
    orderBy: { warehouse: { warehouseName: "asc" } },
  });
  return bins
    .filter((b) => b.actualQty !== 0)
    .map((b) => ({
      teamId: b.warehouse.departments[0]?.id ?? null,
      teamName: b.warehouse.departments[0]?.name ?? b.warehouse.warehouseName,
      storeId: b.warehouse.id,
      storeName: b.warehouse.warehouseName,
      onHand: b.actualQty,
      value: Number(b.stockValue),
    }));
}

// Per-warehouse stock positions for one item (for the Item detail page).
export async function getItemStock(itemId: string): Promise<ItemStockRow[]> {
  const bins = await prisma.bin.findMany({
    where: { itemId },
    include: {
      warehouse: {
        select: {
          warehouseName: true,
          warehouseType: true,
          dealerId: true,
          departments: { select: { name: true }, take: 1 },
        },
      },
    },
    orderBy: { warehouse: { warehouseName: "asc" } },
  });
  return bins
    .filter(
      (b) =>
        b.actualQty !== 0 ||
        b.reservedQty !== 0 ||
        b.heldQty !== 0 ||
        b.orderedQty !== 0,
    )
    .map((b) => ({
      warehouseId: b.warehouseId,
      warehouse: b.warehouse.warehouseName,
      warehouseClass: classifyWarehouse(b.warehouse.warehouseType, b.warehouse.dealerId),
      departmentName: b.warehouse.departments[0]?.name ?? null,
      onHand: b.actualQty,
      reserved: b.reservedQty,
      held: b.heldQty,
      available: b.actualQty - b.reservedQty - b.heldQty,
      ordered: b.orderedQty,
      projected: b.projectedQty,
      valuationRate: Number(b.valuationRate),
      stockValue: Number(b.stockValue),
    }));
}

export type ItemReservationRow = {
  id: string;
  warehouseId: string;
  warehouse: string;
  qty: number;
  referenceType: string | null;
  referenceNo: string | null;
  createdAt: string;
};

// Active explicit holds (StockReservation rows) for one item, for the Item
// detail. Sales-order auto-holds live on the bin, not here.
export async function getItemReservations(
  itemId: string,
): Promise<ItemReservationRow[]> {
  const rows = await prisma.stockReservation.findMany({
    where: { itemId, status: "ACTIVE" },
    include: { warehouse: { select: { warehouseName: true } } },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((r) => ({
    id: r.id,
    warehouseId: r.warehouseId,
    warehouse: r.warehouse.warehouseName,
    qty: r.qty,
    referenceType: r.referenceType,
    referenceNo: r.referenceNo,
    createdAt: r.createdAt.toISOString(),
  }));
}

// ---- Product associated components (ProductComponent) --------------------
// A product's default parts list, defined on the product (separate from any
// BoM). Shown on the product page and used to pre-fill a new BoM.
export type ProductComponentRow = {
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  qty: number;
  rate: number;
};

export async function getProductComponents(
  productId: string,
): Promise<ProductComponentRow[]> {
  const rows = await prisma.productComponent.findMany({
    where: { productId },
    include: { item: { select: { itemCode: true, itemName: true, stockUom: true, valuationRate: true } } },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((r) => ({
    itemId: r.itemId,
    itemCode: r.item.itemCode,
    itemName: r.item.itemName,
    uom: r.item.stockUom,
    qty: r.qty,
    rate: Number(r.item.valuationRate),
  }));
}

export async function saveProductComponents(
  productId: string,
  lines: { itemId: string; qty: number }[],
): Promise<void> {
  // Dedupe by item (last wins) and drop blanks/self-references.
  const byItem = new Map<string, number>();
  for (const l of lines) {
    if (!l.itemId || l.itemId === productId) continue;
    byItem.set(l.itemId, l.qty > 0 ? l.qty : 1);
  }
  await prisma.$transaction([
    prisma.productComponent.deleteMany({ where: { productId } }),
    ...(byItem.size
      ? [
          prisma.productComponent.createMany({
            data: Array.from(byItem, ([itemId, qty]) => ({ productId, itemId, qty })),
          }),
        ]
      : []),
  ]);
}
