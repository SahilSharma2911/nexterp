import { z } from "zod";

export const transporterSchema = z.object({
  name: z.string().trim().min(1, "Transporter name is required"),
  vehicleNo: z.string().trim().optional().nullable(),
  contactPerson: z.string().trim().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
  gstin: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  active: z.boolean().default(true),
});
export type TransporterValues = z.input<typeof transporterSchema>;

export type Transporter = {
  id: string;
  name: string;
  vehicleNo: string | null;
  contactPerson: string | null;
  phone: string | null;
  gstin: string | null;
  notes: string | null;
  active: boolean;
  createdAt: string;
};

// Lightweight option for the dispatch picker — name + default truck to prefill.
export type TransporterOption = {
  id: string;
  name: string;
  vehicleNo: string | null;
};
