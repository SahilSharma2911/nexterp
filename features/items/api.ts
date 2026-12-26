import { api } from "@/lib/axios";
import type { ListResponse } from "@/lib/api-list";
import type {
  Item,
  ItemAnalytics,
  ItemFormValues,
  ItemGroupStats,
  ItemListItem,
  ItemOption,
} from "./schema";
import type { ItemImportRow, ItemImportResult } from "./bulk-schema";
import type { ItemReservationRow, ItemStockRow } from "@/lib/services/items";
import type { ItemLabelRow } from "@/lib/services/item-labels";
import type {
  ItemInventorySummary,
  ItemMovementRow,
} from "@/lib/services/item-inventory";
import type {
  HoldValues,
  ReleaseHoldValues,
  StockHoldRow,
} from "@/features/stock-status/schema";

export type ItemsQuery = {
  page: number;
  limit: number;
  q: string;
  sort: string;
  group?: string;
  operationalType?: string;
  excludeType?: string;
  itemLevel?: string;
};

export async function fetchItems(params: ItemsQuery) {
  const { data } = await api.get<ListResponse<ItemListItem>>("/items", {
    params,
  });
  return data;
}

export async function fetchItemOptions(role?: string) {
  const { data } = await api.get<ItemOption[]>("/items/options", {
    params: role ? { role } : undefined,
  });
  return data;
}

export async function fetchItemInventory(id: string) {
  const { data } = await api.get<ItemInventorySummary>(`/items/${id}/inventory`);
  return data;
}

export async function fetchItemMovements(id: string, page: number, limit: number) {
  const { data } = await api.get<ListResponse<ItemMovementRow>>(
    `/items/${id}/movements`,
    { params: { page, limit } },
  );
  return data;
}

export async function fetchItemLabels(ids: string[]) {
  const { data } = await api.get<ItemLabelRow[]>("/items/labels", {
    params: ids.length ? { ids: ids.join(",") } : {},
  });
  return data;
}

export async function fetchItemStock(id: string) {
  const { data } = await api.get<ItemStockRow[]>(`/items/${id}/stock`);
  return data;
}

export type ItemProductionTeamRow = {
  teamId: string | null;
  teamName: string;
  storeId: string;
  storeName: string;
  onHand: number;
  value: number;
};

export async function fetchItemProductionTeams(id: string) {
  const { data } = await api.get<ItemProductionTeamRow[]>(
    `/items/${id}/production-teams`,
  );
  return data;
}

export async function fetchItemHolds(id: string) {
  const { data } = await api.get<StockHoldRow[]>(`/items/${id}/holds`);
  return data;
}

export async function holdItemStock(
  id: string,
  values: Omit<HoldValues, "itemId">,
) {
  await api.post(`/items/${id}/holds`, values);
}

export async function releaseItemHold(
  id: string,
  values: Omit<ReleaseHoldValues, "itemId">,
) {
  await api.post(`/items/${id}/holds/release`, values);
}

export async function fetchItemReservations(id: string) {
  const { data } = await api.get<ItemReservationRow[]>(
    `/items/${id}/reservations`,
  );
  return data;
}

// Resolve a scanned/typed barcode (or item code) to an item. Returns null if
// nothing matches.
export async function fetchItemByBarcode(code: string) {
  const { data } = await api.get<ItemOption | null>("/items/by-barcode", {
    params: { code },
  });
  return data;
}

export type ScanHit = {
  kind: "item" | "unit" | "batch";
  href: string;
  label: string;
};

// Unified scan: resolves an item, a per-unit barcode, or a batch/lot barcode.
export async function fetchScan(code: string) {
  const { data } = await api.get<ScanHit | null>("/scan", { params: { code } });
  return data;
}

export async function fetchItemGroupStats(group: string) {
  const { data } = await api.get<ItemGroupStats>("/items/group-stats", {
    params: { group },
  });
  return data;
}

export async function fetchItemAnalytics(operationalType?: string) {
  const { data } = await api.get<ItemAnalytics>("/items/analytics", {
    params: operationalType ? { type: operationalType } : undefined,
  });
  return data;
}

export async function fetchItem(id: string) {
  const { data } = await api.get<Item>(`/items/${id}`);
  return data;
}

export async function createItem(values: ItemFormValues) {
  const { data } = await api.post<Item>("/items", values);
  return data;
}

export async function setItemImage(id: string, imageUrl: string | null) {
  const { data } = await api.patch<Item>(`/items/${id}/image`, { imageUrl });
  return data;
}

export async function updateItem(id: string, values: ItemFormValues) {
  const { data } = await api.patch<Item>(`/items/${id}`, values);
  return data;
}

export async function deleteItem(id: string) {
  await api.delete(`/items/${id}`);
}

export async function importItems(rows: ItemImportRow[]) {
  const { data } = await api.post<ItemImportResult>("/items/bulk", { rows });
  return data;
}

export async function generateVariants(id: string) {
  const { data } = await api.post<{ created: number; skipped: number }>(
    `/items/${id}/generate-variants`,
  );
  return data;
}
