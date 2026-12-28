import { prisma } from "@/lib/prisma";

// Tiny global key/value settings store. Keep keys here so they're discoverable.
export const SETTING_KEYS = {
  warrantyAutoRegister: "warranty.autoRegister", // "true" | "false", default true
} as const;

export async function getSetting(key: string): Promise<string | null> {
  const row = await prisma.appSetting.findUnique({ where: { key } });
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await prisma.appSetting.upsert({
    where: { key },
    update: { value },
    create: { key, value },
  });
}

async function getBool(key: string, def: boolean): Promise<boolean> {
  const v = await getSetting(key);
  return v == null ? def : v === "true";
}

// Whether warranty is auto-registered at vehicle delivery (default ON).
export function isWarrantyAutoRegister(): Promise<boolean> {
  return getBool(SETTING_KEYS.warrantyAutoRegister, true);
}

export async function setWarrantyAutoRegister(on: boolean): Promise<void> {
  await setSetting(SETTING_KEYS.warrantyAutoRegister, on ? "true" : "false");
}
