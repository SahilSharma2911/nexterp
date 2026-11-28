import { z } from "zod";

// Single source of truth for the Rack form — used by react-hook-form on the
// client AND by the route handler for validation.
export const rackFormSchema = z.object({
  code: z.string().trim().min(1, "Rack code is required"),
  name: z.string().trim().optional(),
  aisle: z.string().trim().optional(),
  warehouseId: z.string().trim().min(1, "Warehouse is required"),
  disabled: z.boolean(),
});

export type RackFormValues = z.infer<typeof rackFormSchema>;

export const emptyRack: RackFormValues = {
  code: "",
  name: "",
  aisle: "",
  warehouseId: "",
  disabled: false,
};

export type Rack = {
  id: string;
  code: string;
  name: string | null;
  aisle: string | null;
  warehouseId: string;
  warehouseName: string;
  binCount: number;
  disabled: boolean;
};

// Lightweight option for rack pickers (e.g. when creating a bin).
export type RackOption = {
  id: string;
  code: string;
  name: string | null;
  warehouseId: string;
  warehouseName: string;
  label: string; // "Warehouse · Rack"
};

export type RacksTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
