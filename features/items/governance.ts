// Item governance vocabulary (PRD §4.2/§4.3). Operational type is the
// physical/production role, kept separate from the commercial category
// (Item.itemGroup). Allowed-use flags gate selection in each module.

export const OPERATIONAL_TYPES = [
  "RAW_MATERIAL",
  "COMPONENT",
  "SUBASSEMBLY",
  "FINISHED_GOOD",
  "SPARE_PART",
  "ACCESSORY",
  "PACKAGING",
  "CONSUMABLE",
  "NON_STOCK",
] as const;
export type OperationalType = (typeof OPERATIONAL_TYPES)[number];

export const OPERATIONAL_TYPE_LABELS: Record<OperationalType, string> = {
  RAW_MATERIAL: "Raw Material",
  COMPONENT: "Component",
  SUBASSEMBLY: "Subassembly",
  FINISHED_GOOD: "Finished Good",
  SPARE_PART: "Spare Part",
  ACCESSORY: "Accessory",
  PACKAGING: "Packaging",
  CONSUMABLE: "Consumable",
  NON_STOCK: "Non-stock",
};

export const ITEM_LIFECYCLES = ["DRAFT", "ACTIVE", "INACTIVE"] as const;
export type ItemLifecycle = (typeof ITEM_LIFECYCLES)[number];

export const ITEM_LIFECYCLE_LABELS: Record<ItemLifecycle, string> = {
  DRAFT: "Draft",
  ACTIVE: "Active",
  INACTIVE: "Inactive",
};

export const ALLOWED_USE_FLAGS = [
  { key: "canPurchase", label: "Purchase" },
  { key: "canManufacture", label: "Manufacture" },
  { key: "canSell", label: "Sell" },
  { key: "canConsume", label: "Consume" },
  { key: "canBeBomComponent", label: "BOM component" },
  { key: "canBeBomOutput", label: "BOM output" },
  { key: "canBeSparePart", label: "Spare part" },
  { key: "canBeAccessory", label: "Accessory" },
] as const;
export type AllowedUseKey = (typeof ALLOWED_USE_FLAGS)[number]["key"];
