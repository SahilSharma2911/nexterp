// Standard item groups for an EV dealership's stock. Spare Part and Accessory
// also surface as their own modules under Dealership.
export const SPARE_PART_GROUP = "Spare Part";
export const ACCESSORY_GROUP = "Accessory";
export const GENERAL_GROUP = "General";

// Item CLASSIFICATION — a single mutually-exclusive value stored in
// Item.itemGroup. Kept deliberately short: most dealership stock is a spare part
// or an accessory, and everything else (incl. manufacturing inputs / finished
// vehicles) falls under General. Existing items keep whatever value they already
// have; this list only controls what's offered when adding/filtering stock.
export const ITEM_CLASSIFICATIONS: {
  value: string;
  label: string;
  description: string;
}[] = [
  {
    value: SPARE_PART_GROUP,
    label: "Spare Part",
    description: "Replaceable part — battery, tyre, motor…",
  },
  {
    value: ACCESSORY_GROUP,
    label: "Accessory",
    description: "Add-on — helmet, mats, charger…",
  },
  {
    value: GENERAL_GROUP,
    label: "General",
    description: "Any other stock item — raw materials, parts, finished goods.",
  },
];

// Values only — used by the list filter and bulk-import validation.
export const COMMON_ITEM_GROUPS = ITEM_CLASSIFICATIONS.map((c) => c.value);

// Shown for an item with no classification set.
export const UNCLASSIFIED_LABEL = "Unclassified";
