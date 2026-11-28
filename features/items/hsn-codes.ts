// Curated HSN (Harmonized System of Nomenclature) codes for an EV dealership's
// stock. The Electric-Vehicle module is listed FIRST so it's the obvious default
// when classifying Seeka's stock; general vehicle parts, accessories, consumables
// and service SAC codes follow. Shown as a searchable picker on the item form
// (filterable by code or description). Codes are India GST HSN/SAC headings —
// pick the closest; a finer 8-digit code can be typed if needed.

export type HsnCode = { code: string; description: string; group: string };

export const HSN_GROUPS = {
  EV: "Electric Vehicles",
  EV_COMPONENTS: "EV Components",
  PARTS: "Vehicle Parts",
  ACCESSORIES: "Accessories",
  CONSUMABLES: "Consumables",
  SERVICES: "Services (SAC)",
} as const;

// Order matters — EV first (the "electric vehicle module" at the top).
export const HSN_CODES: HsnCode[] = [
  // --- Electric Vehicles (pinned on top) ---
  { code: "870380", description: "Electric car — only electric motor for propulsion", group: HSN_GROUPS.EV },
  { code: "871160", description: "Electric two-wheeler — e-scooter / e-motorcycle", group: HSN_GROUPS.EV },
  { code: "870390", description: "Electric three-wheeler / e-rickshaw (passenger)", group: HSN_GROUPS.EV },
  { code: "870460", description: "Electric goods vehicle — e-LCV / cargo", group: HSN_GROUPS.EV },
  { code: "8703", description: "Motor car (passenger vehicle)", group: HSN_GROUPS.EV },
  { code: "8711", description: "Motorcycle / scooter", group: HSN_GROUPS.EV },

  // --- EV Components ---
  { code: "850760", description: "Lithium-ion battery / EV battery pack", group: HSN_GROUPS.EV_COMPONENTS },
  { code: "850440", description: "EV charger / charging station (static converter)", group: HSN_GROUPS.EV_COMPONENTS },
  { code: "8501", description: "Electric motor (traction motor)", group: HSN_GROUPS.EV_COMPONENTS },
  { code: "8544", description: "Wiring harness / electrical cable", group: HSN_GROUPS.EV_COMPONENTS },

  // --- Vehicle Parts ---
  { code: "8708", description: "Parts & accessories of motor vehicles (4-wheeler)", group: HSN_GROUPS.PARTS },
  { code: "8714", description: "Parts & accessories of two / three-wheelers", group: HSN_GROUPS.PARTS },
  { code: "4011", description: "New pneumatic tyre", group: HSN_GROUPS.PARTS },
  { code: "4013", description: "Inner tube", group: HSN_GROUPS.PARTS },
  { code: "8512", description: "Electrical lighting / signalling — lights, horn, wipers", group: HSN_GROUPS.PARTS },
  { code: "8539", description: "Lamps & bulbs", group: HSN_GROUPS.PARTS },
  { code: "8483", description: "Transmission / bearings / gears", group: HSN_GROUPS.PARTS },
  { code: "7007", description: "Safety / toughened glass (windscreen)", group: HSN_GROUPS.PARTS },
  { code: "8302", description: "Mountings, fittings & brackets", group: HSN_GROUPS.PARTS },
  { code: "8707", description: "Vehicle body", group: HSN_GROUPS.PARTS },
  { code: "8706", description: "Chassis fitted with engine / motor", group: HSN_GROUPS.PARTS },

  // --- Accessories ---
  { code: "650610", description: "Helmet (safety headgear)", group: HSN_GROUPS.ACCESSORIES },
  { code: "870821", description: "Seat belts", group: HSN_GROUPS.ACCESSORIES },
  { code: "5705", description: "Floor mats / carpets", group: HSN_GROUPS.ACCESSORIES },
  { code: "6307", description: "Seat / body covers (textile)", group: HSN_GROUPS.ACCESSORIES },
  { code: "3926", description: "Plastic accessories — trims, covers", group: HSN_GROUPS.ACCESSORIES },
  { code: "4016", description: "Rubber accessories — grips, seals, mats", group: HSN_GROUPS.ACCESSORIES },

  // --- Consumables ---
  { code: "2710", description: "Lubricating oil / grease", group: HSN_GROUPS.CONSUMABLES },
  { code: "3819", description: "Brake fluid / hydraulic fluid", group: HSN_GROUPS.CONSUMABLES },
  { code: "3820", description: "Coolant / antifreeze", group: HSN_GROUPS.CONSUMABLES },
  { code: "3405", description: "Polish / wax / cleaner", group: HSN_GROUPS.CONSUMABLES },

  // --- Services (SAC) ---
  { code: "998714", description: "Maintenance & repair of motor vehicles", group: HSN_GROUPS.SERVICES },
];

const BY_CODE = new Map(HSN_CODES.map((h) => [h.code, h]));

// Human label for a stored code: "870380 — Electric car …" (falls back to the
// bare code for custom/unknown values).
export function hsnLabel(code?: string | null): string {
  if (!code) return "";
  const hit = BY_CODE.get(code);
  return hit ? `${hit.code} — ${hit.description}` : code;
}
