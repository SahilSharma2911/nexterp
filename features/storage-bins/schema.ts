import { z } from "zod";

// Single source of truth for the Storage Bin form — used by react-hook-form on
// the client AND by the route handler for validation. The warehouse is derived
// from the chosen rack, so only rackId is persisted here.
export const storageBinFormSchema = z.object({
  code: z.string().trim().min(1, "Bin code is required"),
  name: z.string().trim().optional(),
  rackId: z.string().trim().min(1, "Rack is required"),
  disabled: z.boolean(),
});

export type StorageBinFormValues = z.infer<typeof storageBinFormSchema>;

export const emptyStorageBin: StorageBinFormValues = {
  code: "",
  name: "",
  rackId: "",
  disabled: false,
};

export type StorageBin = {
  id: string;
  code: string;
  name: string | null;
  rackId: string;
  rackCode: string;
  warehouseId: string;
  warehouseName: string;
  itemCount: number;
  disabled: boolean;
};

// Lightweight option for bin pickers (e.g. placing an item into a bin).
export type StorageBinOption = {
  id: string;
  code: string;
  name: string | null;
  rackId: string;
  rackCode: string;
  warehouseId: string;
  warehouseName: string;
  label: string; // "Warehouse · Rack · Bin"
};

export type StorageBinsTableMeta = {
  sort: string;
  onSort: (field: string) => void;
};
