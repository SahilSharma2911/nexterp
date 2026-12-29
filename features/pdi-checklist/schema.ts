import { z } from "zod";

export const pdiChecklistItemSchema = z.object({
  category: z.string().trim().min(1, "Category is required"),
  label: z.string().trim().min(1, "Checklist item is required"),
});

export const pdiChecklistUpdateSchema = z.object({
  category: z.string().trim().min(1).optional(),
  label: z.string().trim().min(1).optional(),
  active: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

export type PdiChecklistItemValues = z.infer<typeof pdiChecklistItemSchema>;
export type PdiChecklistUpdateValues = z.infer<typeof pdiChecklistUpdateSchema>;

export type PdiChecklistRow = {
  id: string;
  category: string;
  label: string;
  sortOrder: number;
  active: boolean;
};
