// Standard item groups for an EV dealership's stock. Two of these — Spare Part
// and Accessory — also surface as their own modules under Dealership.
export const SPARE_PART_GROUP = "Spare Part";
export const ACCESSORY_GROUP = "Accessory";

// The full item CLASSIFICATION (manager's spec) — a single mutually-exclusive
// value stored in Item.itemGroup. Covers the whole EV manufacturing + dealership
// flow, from raw materials through finished vehicles to spare parts.
export const ITEM_CLASSIFICATIONS: {
  value: string;
  label: string;
  description: string;
}[] = [
  {
    value: "Raw Material",
    label: "Raw Material",
    description: "Inputs consumed in production — cells, metal, wiring.",
  },
  {
    value: "Component",
    label: "Component",
    description: "A part used to build a subassembly or vehicle.",
  },
  {
    value: "Subassembly",
    label: "Subassembly",
    description: "A built-up module — battery pack, motor assembly.",
  },
  {
    value: "Finished Vehicle",
    label: "Finished Vehicle",
    description: "A complete EV, ready for sale.",
  },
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
    value: "Consumable",
    label: "Consumable",
    description: "Used up in service — fluids, lubricants, cleaners.",
  },
];

// Values only — used by the list filter and bulk-import validation.
export const COMMON_ITEM_GROUPS = ITEM_CLASSIFICATIONS.map((c) => c.value);

// Shown for an item with no classification set.
export const UNCLASSIFIED_LABEL = "Unclassified";
