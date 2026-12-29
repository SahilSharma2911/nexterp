import { prisma } from "@/lib/prisma";
import {
  PDI_CATEGORIES,
  PDI_CHECKLIST_V2,
} from "@/modules/dms/vehicles/lifecycle-schema";

// Admin-managed PDI checklist template. Head office owns the lines; every
// inspection (staff + dealer portal) is seeded from the *active* rows here.
//
// The hardcoded PDI_CHECKLIST_V2 is only a fallback/seed: if the table is empty
// (fresh env, before the first admin edit) reads fall back to it so a PDI can
// still be run, and seedPdiChecklist() copies it in so admins have rows to edit.

export type PdiChecklistRow = {
  id: string;
  category: string;
  label: string;
  sortOrder: number;
  active: boolean;
};

export type PdiChecklistGroup = { category: string; items: { label: string }[] };

// The built-in default as a flat, ordered list (category order preserved).
function defaultRows(): { category: string; label: string; sortOrder: number }[] {
  return PDI_CATEGORIES.flatMap((category, gi) =>
    PDI_CHECKLIST_V2[category].map((label, ii) => ({
      category,
      label,
      sortOrder: gi * 100 + ii,
    })),
  );
}

// All rows for the admin editor (active + inactive), in display order. On the
// first visit (empty table) this copies in the built-in standard list so the
// admin has the usual lines to start editing from.
export async function listPdiChecklist(): Promise<PdiChecklistRow[]> {
  await seedPdiChecklist();
  const rows = await prisma.pdiChecklistItem.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return rows.map((r) => ({
    id: r.id,
    category: r.category,
    label: r.label,
    sortOrder: r.sortOrder,
    active: r.active,
  }));
}

// The active template an inspection should use, grouped by category (keeping
// first-seen category order). Falls back to the built-in default when empty.
export async function getActivePdiChecklist(): Promise<PdiChecklistGroup[]> {
  const rows = await prisma.pdiChecklistItem.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { category: true, label: true },
  });
  const source =
    rows.length > 0
      ? rows
      : defaultRows().map((r) => ({ category: r.category, label: r.label }));

  const groups: PdiChecklistGroup[] = [];
  for (const r of source) {
    let g = groups.find((x) => x.category === r.category);
    if (!g) {
      g = { category: r.category, items: [] };
      groups.push(g);
    }
    g.items.push({ label: r.label });
  }
  return groups;
}

// Idempotently copy the built-in default into the table (only when empty), so a
// new environment gives admins the standard list to start editing from.
export async function seedPdiChecklist(): Promise<number> {
  const count = await prisma.pdiChecklistItem.count();
  if (count > 0) return 0;
  await prisma.pdiChecklistItem.createMany({ data: defaultRows() });
  return prisma.pdiChecklistItem.count();
}

export async function createPdiChecklistItem(values: {
  category: string;
  label: string;
}): Promise<PdiChecklistRow> {
  // Append to the end of its category.
  const last = await prisma.pdiChecklistItem.findFirst({
    where: { category: values.category },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  const r = await prisma.pdiChecklistItem.create({
    data: {
      category: values.category.trim(),
      label: values.label.trim(),
      sortOrder: (last?.sortOrder ?? 0) + 1,
    },
  });
  return { id: r.id, category: r.category, label: r.label, sortOrder: r.sortOrder, active: r.active };
}

export async function updatePdiChecklistItem(
  id: string,
  values: { category?: string; label?: string; active?: boolean; sortOrder?: number },
): Promise<PdiChecklistRow> {
  const r = await prisma.pdiChecklistItem.update({
    where: { id },
    data: {
      ...(values.category !== undefined ? { category: values.category.trim() } : {}),
      ...(values.label !== undefined ? { label: values.label.trim() } : {}),
      ...(values.active !== undefined ? { active: values.active } : {}),
      ...(values.sortOrder !== undefined ? { sortOrder: values.sortOrder } : {}),
    },
  });
  return { id: r.id, category: r.category, label: r.label, sortOrder: r.sortOrder, active: r.active };
}

export async function deletePdiChecklistItem(id: string): Promise<void> {
  await prisma.pdiChecklistItem.delete({ where: { id } });
}
