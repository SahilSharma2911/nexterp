import { z } from "zod";
import { ITEM_LIFECYCLES, OPERATIONAL_TYPES } from "./governance";

export const itemSpecSchema = z.object({
  label: z.string().trim(),
  value: z.string().trim(),
});

export const itemVariantAttrSchema = z.object({
  attribute: z.string().trim(),
  values: z.string().trim(),
});

export const itemUomSchema = z.object({
  uom: z.string().trim(),
  conversionFactor: z.number().positive("Factor must be > 0"),
  isPurchase: z.boolean(),
  isSale: z.boolean(),
});
export type ItemUomRow = z.infer<typeof itemUomSchema>;

// Single source of truth for the Item form — used by react-hook-form on the
// client AND by the route handler for validation.
export const itemFormSchema = z.object({
  itemCode: z.string().trim(), // blank -> auto-generated SKU (e.g. ITEM-00042)
  itemName: z.string().trim().min(1, "Item Name is required"),
  description: z.string().trim().optional(),
  itemGroup: z.string().trim().optional(),
  operationalType: z.enum(OPERATIONAL_TYPES).optional().nullable(),
  manufacturer: z.string().trim().optional(),
  modelNo: z.string().trim().optional(),
  rtoRequired: z.boolean(), // vehicle models: does a built unit need RTO registration?
  lifecycleStatus: z.enum(ITEM_LIFECYCLES),
  canPurchase: z.boolean(),
  canManufacture: z.boolean(),
  canSell: z.boolean(),
  canConsume: z.boolean(),
  canBeBomComponent: z.boolean(),
  canBeBomOutput: z.boolean(),
  canBeSparePart: z.boolean(),
  canBeAccessory: z.boolean(),
  brand: z.string().trim().optional(),
  barcode: z.string().trim().optional(),
  taxCode: z.string().trim().optional(),
  storageBinId: z.string().trim().optional(), // physical bin this item lives in
  defaultWarehouseId: z.string().trim().optional(), // default receive/issue warehouse
  stockUom: z.string().trim().min(1, "UOM is required"),
  isStockItem: z.boolean(),
  hasSerialNo: z.boolean(),
  hasBatchNo: z.boolean(),
  shelfLifeDays: z.number().int().min(0).optional().nullable(),
  requireExpiry: z.boolean(),
  serialPrefix: z.string().trim().optional().nullable(),
  valuationRate: z.number().min(0, "Must be ≥ 0"), // cost
  salesRate: z.number().min(0, "Must be ≥ 0"), // legacy base price (no longer edited; kept as fallback)
  dealerPrice: z.number().min(0, "Must be ≥ 0"), // selling to a dealer / distributor
  customerPrice: z.number().min(0, "Must be ≥ 0"), // selling to an end customer
  // NOTE: pickItemPrice() below resolves the right price for a given buyer.
  reorderLevel: z.number().min(0, "Must be ≥ 0"),
  imageUrl: z.string().optional().nullable(),
  disabled: z.boolean(),
  hasVariants: z.boolean(),
  // Catalogue tier + its associations. CENTRAL = master catalogue;
  // PRODUCT = product-level item linked to a finished Product (productId) and
  // optionally a central master (centralItemId).
  itemLevel: z.enum(["CENTRAL", "PRODUCT"]),
  centralItemId: z.string().trim().optional().nullable(),
  // A product-level item can be associated with many finished Products.
  productIds: z.array(z.string()),
  // A finished Product can pull many items (product-level OR central).
  associatedItemIds: z.array(z.string()),
  specifications: z.array(itemSpecSchema),
  variantAttributes: z.array(itemVariantAttrSchema),
  itemUoms: z.array(itemUomSchema),
  // Opening stock — set once when creating a stock item. Not stored on the Item;
  // the API posts it as an OPENING_STOCK receipt (batch/serial handled too).
  openingQty: z.number().min(0).optional().nullable(),
  openingWarehouseId: z.string().optional().nullable(),
  openingRate: z.number().min(0).optional().nullable(),
  openingBatchNo: z.string().trim().optional(),
  openingBatchExpiry: z.string().optional().nullable(),
  openingSerials: z.string().optional().nullable(),
}).superRefine((v, ctx) => {
  // A template's code is the prefix for every variant SKU, so it can't be
  // auto-generated — require it. Normal items may leave it blank.
  if (v.hasVariants && !v.itemCode.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Give the template an Item Code — it's the prefix for each variant SKU.",
      path: ["itemCode"],
    });
  }
});

export type ItemFormValues = z.infer<typeof itemFormSchema>;

export const emptyItem: ItemFormValues = {
  itemCode: "",
  itemName: "",
  description: "",
  itemGroup: "",
  operationalType: null,
  manufacturer: "",
  modelNo: "",
  rtoRequired: true,
  lifecycleStatus: "ACTIVE",
  canPurchase: true,
  canManufacture: true,
  canSell: true,
  canConsume: true,
  canBeBomComponent: true,
  // Defaults describe a Part (the common case) — not a finished output, not an
  // accessory. Picking "Finished product" flips these via applyItemKind.
  canBeBomOutput: false,
  canBeSparePart: true,
  canBeAccessory: false,
  brand: "",
  barcode: "",
  taxCode: "",
  storageBinId: "",
  defaultWarehouseId: "",
  stockUom: "Nos",
  isStockItem: true,
  hasSerialNo: false,
  hasBatchNo: false,
  shelfLifeDays: null,
  requireExpiry: false,
  serialPrefix: null,
  valuationRate: 0,
  salesRate: 0,
  dealerPrice: 0,
  customerPrice: 0,
  reorderLevel: 0,
  imageUrl: null,
  disabled: false,
  hasVariants: false,
  itemLevel: "CENTRAL",
  centralItemId: null,
  productIds: [],
  associatedItemIds: [],
  specifications: [],
  variantAttributes: [],
  itemUoms: [],
  openingQty: null,
  openingWarehouseId: null,
  openingRate: null,
  openingBatchNo: "",
  openingBatchExpiry: null,
  openingSerials: null,
};

export type ItemSpec = { label: string; value: string };
export type ItemVariantAttr = { attribute: string; values: string };

// Full record returned by GET /api/items/:id
export type Item = {
  id: string;
  itemCode: string;
  itemName: string;
  description: string | null;
  itemGroup: string | null;
  operationalType: string | null;
  manufacturer: string | null;
  modelNo: string | null;
  rtoRequired: boolean;
  lifecycleStatus: string;
  canPurchase: boolean;
  canManufacture: boolean;
  canSell: boolean;
  canConsume: boolean;
  canBeBomComponent: boolean;
  canBeBomOutput: boolean;
  canBeSparePart: boolean;
  canBeAccessory: boolean;
  brand: string | null;
  barcode: string | null;
  taxCode: string | null;
  storageBinId: string | null;
  storageLocation: string | null; // "Warehouse · Rack · Bin" for display
  defaultWarehouseId: string | null;
  defaultWarehouseName: string | null;
  stockUom: string;
  isStockItem: boolean;
  hasSerialNo: boolean;
  hasBatchNo: boolean;
  shelfLifeDays: number | null;
  requireExpiry: boolean;
  serialPrefix: string | null;
  valuationRate: number;
  salesRate: number;
  dealerPrice: number;
  customerPrice: number;
  reorderLevel: number;
  imageUrl: string | null;
  disabled: boolean;
  createdBy: string | null;
  createdAt: string;
  hasVariants: boolean;
  variantOfId: string | null;
  variantOfCode: string | null;
  variantOfName: string | null;
  itemLevel: string;
  centralItemId: string | null;
  centralItemCode: string | null;
  centralItemName: string | null;
  // Finished Products this product-level item is associated with.
  productIds: string[];
  associatedProducts: { id: string; itemCode: string; itemName: string }[];
  // The items a finished Product pulls (product-level or central).
  associatedItemIds: string[];
  associatedItems: {
    id: string;
    itemCode: string;
    itemName: string;
    itemLevel: string;
  }[];
  specifications: ItemSpec[];
  variantAttributes: ItemVariantAttr[];
  itemUoms: ItemUomRow[];
  variants: { id: string; itemCode: string; itemName: string }[];
};

// Lighter row returned by the list endpoint.
// How an item's on-hand units bifurcate (MoM #3). The parts sum to onHand.
export type StockSplit = {
  available: number; // free to allocate
  production: number; // reserved for work orders
  sale: number; // reserved for dealer / sales order / customer
  otherReserved: number; // manual / other reservations
  onHold: number; // quality inspection / blocked (non-damaged holds)
  damaged: number; // damaged / rejected (DAMAGED hold)
};

export const emptyStockSplit: StockSplit = {
  available: 0,
  production: 0,
  sale: 0,
  otherReserved: 0,
  onHold: 0,
  damaged: 0,
};

// Where an item's company stock physically sits. manufacturing + inStock = the
// company on-hand (onHand). atDealers is OUT with dealers — deducted on
// allocation, so it is NOT part of onHand; shown only for reference.
export type StockLocation = {
  manufacturing: number; // in production departments' stores (WIP)
  inStock: number; // in ordinary company stock warehouses
  atDealers: number; // out with dealers / distributors (not company stock)
};

export const emptyStockLocation: StockLocation = {
  manufacturing: 0,
  inStock: 0,
  atDealers: 0,
};

export type ItemListItem = {
  id: string;
  itemCode: string;
  itemName: string;
  itemGroup: string | null;
  brand: string | null;
  stockUom: string;
  isStockItem: boolean;
  valuationRate: number;
  dealerPrice: number;
  customerPrice: number;
  onHand: number; // company on-hand (manufacturing + inStock); excludes dealer stock
  stock: StockSplit; // the bifurcation of onHand
  location: StockLocation; // where that on-hand sits (+ dealer-held, for reference)
  producedQty: number; // cumulative built via work orders (products / BoM output)
  disabled: boolean;
  hasVariants: boolean;
  isVariant: boolean;
  hasSerialNo: boolean;
  hasBatchNo: boolean;
  imageUrl: string | null;
};

// Lightweight option for item pickers in documents.
export type ItemOption = {
  id: string;
  itemCode: string;
  itemName: string;
  stockUom: string;
  valuationRate: number;
  salesRate: number;
  dealerPrice: number;
  customerPrice: number;
  imageUrl: string | null;
  defaultWarehouseId: string | null;
  barcode: string | null;
  hasBatchNo: boolean;
  hasSerialNo: boolean;
  rtoRequired: boolean; // vehicle model: does a built unit need RTO registration?
  itemLevel: string; // CENTRAL | PRODUCT — catalogue tier
  hasStock: boolean; // any on-hand now — tracking mode is locked once true
  onHand: number; // current stock balance (drives the vehicle-register cap)
};

// Who we're selling to — picks which price tier applies. "basic" is the base /
// fallback used when a specific tier isn't set.
export type PriceAudience = "basic" | "dealer" | "customer";

// The item price fields needed to resolve a rate. dealerPrice / customerPrice
// are the two user-set selling prices; salesRate is a legacy base price kept
// only as a fallback for older items; valuationRate (cost) is the last resort.
export type ItemPriced = {
  dealerPrice: number;
  customerPrice: number;
  salesRate?: number; // legacy base price — fallback for items priced before the split
  valuationRate?: number; // cost — last-resort fallback
};

// Resolve the price for a buyer. Dealer and Customer each use their own price
// if set, else fall back to the other tier, then to any legacy base price, then
// to cost. Single source of truth for "what rate applies" across the platform
// (sales docs, fulfilments, vehicle pricing, etc.).
export function pickItemPrice(item: ItemPriced, audience: PriceAudience): number {
  const dealer = Number(item.dealerPrice) || 0;
  const customer = Number(item.customerPrice) || 0;
  const legacy = Number(item.salesRate ?? 0) || 0;
  const cost = Number(item.valuationRate ?? 0) || 0;
  if (audience === "dealer") return dealer || customer || legacy || cost;
  // "customer" and the generic "basic" default both lead with the customer price.
  return customer || dealer || legacy || cost;
}

// Map an item-request channel to the price tier that should apply.
export function audienceForChannel(channel: string): PriceAudience {
  if (channel === "DEALER" || channel === "DISTRIBUTOR") return "dealer";
  if (channel === "INDEPENDENT_CUSTOMER") return "customer";
  return "basic";
}

// Shape of the TanStack Table `meta` for the items table.
export type ItemsTableMeta = {
  sort: string;
  onSort: (field: string) => void;
  // Section the rows belong to — row links point here ("/stock/items" by
  // default, "/stock/products" on the Products page).
  basePath: string;
};

export type ItemAnalytics = {
  total: number; // every item in the master, incl. disabled
  active: number; // not disabled
  disabled: number;
  stockItems: number; // active + quantity tracked in inventory
  nonStock: number; // active but not stock-tracked (services etc.)
  inStock: number; // stock items with on-hand > 0
  lowStock: number; // stock items with on-hand below reorder level
  stockValue: number; // total valuation across all bins
  unclassified: number; // active items with no classification
  byGroup: { name: string; value: number }[];
};

// Headline stats for one item group (e.g. the Spare Parts / Accessories module).
export type ItemGroupStats = {
  total: number;
  inStock: number;
  lowStock: number;
  stockValue: number;
};
