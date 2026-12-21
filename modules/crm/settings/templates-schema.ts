import { z } from "zod";

export type MessageTemplate = {
  key: string; name: string; body: string; defaultBody: string | null; vars: string[];
  active: boolean; isEvent: boolean; customized: boolean; updatedBy: string | null;
};

export const templateSaveSchema = z.object({
  key: z.string().max(80).optional().nullable(),
  name: z.string().trim().max(80),
  body: z.string().max(1000),
  active: z.boolean(),
});
