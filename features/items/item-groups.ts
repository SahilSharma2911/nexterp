// Standard item groups for an EV dealership's stock. Two of these — Spare Part
// and Accessory — also surface as their own modules under Dealership.
export const SPARE_PART_GROUP = "Spare Part";
export const ACCESSORY_GROUP = "Accessory";

// Minimal set — tyres, batteries, motors etc. are all Spare Parts; fluids are
// Consumables. Keep it to a handful so items land in an obvious bucket.
export const COMMON_ITEM_GROUPS = [
  SPARE_PART_GROUP, // incl. battery, tyre, motor & other replaceable parts
  ACCESSORY_GROUP, // add-ons: helmet, mats, charger, covers…
  "Consumable", // used up in service: fluids, lubricants, cleaners
  "Other",
] as const;

// Shown as "Standard Item" in the UI; stored as no group (null itemGroup).
export const STANDARD_ITEM_LABEL = "Standard Item";

// Mutually-exclusive item category, rendered as checkboxes on the item form.
// A blank value means a plain stock item; the other two drive the Dealership
// Spare Parts / Accessories modules.
export const ITEM_CATEGORIES: {
  value: string;
  label: string;
  description: string;
}[] = [
  {
    value: "",
    label: STANDARD_ITEM_LABEL,
    description: "A regular stock item.",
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
];
