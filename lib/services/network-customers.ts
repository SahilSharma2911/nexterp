import { prisma } from "@/lib/prisma";

// Staff-side "all customers" across the whole network — who they are, and what
// was sold to them and BY WHOM (a dealer / distributor, or Seeka direct). Mirror
// of the dealer-portal My Customers, but network-wide with seller attribution.

const SEEKA_DIRECT = "Seeka (direct)";

export type NetworkCustomerRow = {
  id: string;
  customerName: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  vehicleCount: number;
  partSaleCount: number;
  totalValue: number;
  lastActivityAt: string | null;
  sellers: string[]; // distinct seller names
};

export async function getNetworkCustomers(): Promise<NetworkCustomerRow[]> {
  const [customers, vehicles, sales] = await Promise.all([
    prisma.customer.findMany({
      select: { id: true, customerName: true, phone: true, email: true, city: true },
    }),
    prisma.vehicle.findMany({
      where: { status: "DELIVERED", customerId: { not: null } },
      select: {
        customerId: true,
        deliveredAt: true,
        sellingRate: true,
        dealer: { select: { name: true } },
      },
    }),
    prisma.dealerSale.findMany({
      where: { customerId: { not: null } },
      select: { customerId: true, amount: true, soldAt: true, dealerId: true },
    }),
  ]);

  // Resolve dealer names for part sales in one query.
  const dealerIds = [...new Set(sales.map((s) => s.dealerId))];
  const dealers = dealerIds.length
    ? await prisma.dealer.findMany({
        where: { id: { in: dealerIds } },
        select: { id: true, name: true },
      })
    : [];
  const dealerName = new Map(dealers.map((d) => [d.id, d.name]));

  type Agg = {
    vehicles: number;
    parts: number;
    value: number;
    last: Date | null;
    sellers: Set<string>;
  };
  const agg = new Map<string, Agg>();
  const get = (id: string) => {
    let a = agg.get(id);
    if (!a) {
      a = { vehicles: 0, parts: 0, value: 0, last: null, sellers: new Set() };
      agg.set(id, a);
    }
    return a;
  };
  const bump = (a: Agg, at: Date | null) => {
    if (at && (!a.last || at > a.last)) a.last = at;
  };

  for (const v of vehicles) {
    const a = get(v.customerId as string);
    a.vehicles += 1;
    a.value += Number(v.sellingRate ?? 0);
    a.sellers.add(v.dealer?.name ?? SEEKA_DIRECT);
    bump(a, v.deliveredAt);
  }
  for (const s of sales) {
    const a = get(s.customerId as string);
    a.parts += 1;
    a.value += Number(s.amount ?? 0);
    a.sellers.add(dealerName.get(s.dealerId) ?? SEEKA_DIRECT);
    bump(a, s.soldAt);
  }

  return customers
    .map((c) => {
      const a = agg.get(c.id);
      return {
        id: c.id,
        customerName: c.customerName,
        phone: c.phone,
        email: c.email,
        city: c.city,
        vehicleCount: a?.vehicles ?? 0,
        partSaleCount: a?.parts ?? 0,
        totalValue: a?.value ?? 0,
        lastActivityAt: a?.last ? a.last.toISOString() : null,
        sellers: a ? [...a.sellers] : [],
      };
    })
    .sort((x, y) => {
      // Most recent activity first; customers with no sales fall to the bottom.
      if (!!x.lastActivityAt !== !!y.lastActivityAt) return x.lastActivityAt ? -1 : 1;
      if (x.lastActivityAt && y.lastActivityAt)
        return y.lastActivityAt.localeCompare(x.lastActivityAt);
      return x.customerName.localeCompare(y.customerName);
    });
}

export type NetworkCustomerSale = {
  id: string;
  kind: "VEHICLE" | "PART";
  title: string; // vehicle model·variant, or part name
  subtitle: string | null; // VIN / qty
  seller: string;
  amount: number;
  at: string | null;
  vehicleId: string | null; // link target for vehicles
};

export type NetworkCustomerDetail = {
  id: string;
  code: string | null;
  customerName: string;
  phone: string | null;
  email: string | null;
  pan: string | null;
  aadhaar: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  classification: string | null;
  totalValue: number;
  sales: NetworkCustomerSale[]; // newest first
};

export async function getNetworkCustomerDetail(
  customerId: string,
): Promise<NetworkCustomerDetail | null> {
  const c = await prisma.customer.findUnique({
    where: { id: customerId },
    select: {
      id: true,
      code: true,
      customerName: true,
      phone: true,
      email: true,
      pan: true,
      aadhaar: true,
      addressLine1: true,
      addressLine2: true,
      postalCode: true,
      city: true,
      state: true,
      classification: true,
    },
  });
  if (!c) return null;

  const [vehicles, sales] = await Promise.all([
    prisma.vehicle.findMany({
      where: { customerId, status: "DELIVERED" },
      orderBy: { deliveredAt: "desc" },
      select: {
        id: true,
        vin: true,
        model: true,
        variant: true,
        color: true,
        deliveredAt: true,
        sellingRate: true,
        dealer: { select: { name: true } },
      },
    }),
    prisma.dealerSale.findMany({
      where: { customerId },
      orderBy: { soldAt: "desc" },
      select: {
        id: true,
        itemId: true,
        qty: true,
        amount: true,
        soldAt: true,
        dealerId: true,
      },
    }),
  ]);

  // Item names + dealer names for the part sales.
  const itemIds = [...new Set(sales.map((s) => s.itemId))];
  const dealerIds = [...new Set(sales.map((s) => s.dealerId))];
  const [items, dealers] = await Promise.all([
    itemIds.length
      ? prisma.item.findMany({ where: { id: { in: itemIds } }, select: { id: true, itemName: true, stockUom: true } })
      : Promise.resolve([]),
    dealerIds.length
      ? prisma.dealer.findMany({ where: { id: { in: dealerIds } }, select: { id: true, name: true } })
      : Promise.resolve([]),
  ]);
  const itemOf = new Map(items.map((i) => [i.id, i]));
  const dealerName = new Map(dealers.map((d) => [d.id, d.name]));

  const saleRows: NetworkCustomerSale[] = [
    ...vehicles.map((v) => ({
      id: `v-${v.id}`,
      kind: "VEHICLE" as const,
      title: `${v.model}${v.variant ? ` · ${v.variant}` : ""}${v.color ? ` · ${v.color}` : ""}`,
      subtitle: v.vin,
      seller: v.dealer?.name ?? SEEKA_DIRECT,
      amount: Number(v.sellingRate ?? 0),
      at: v.deliveredAt ? v.deliveredAt.toISOString() : null,
      vehicleId: v.id,
    })),
    ...sales.map((s) => {
      const it = itemOf.get(s.itemId);
      const qty = Number(s.qty ?? 0);
      return {
        id: `p-${s.id}`,
        kind: "PART" as const,
        title: it?.itemName ?? "Spare part / accessory",
        subtitle: `${qty} ${it?.stockUom ?? "qty"}`,
        seller: dealerName.get(s.dealerId) ?? SEEKA_DIRECT,
        amount: Number(s.amount ?? 0),
        at: s.soldAt ? s.soldAt.toISOString() : null,
        vehicleId: null,
      };
    }),
  ].sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));

  const address =
    [c.addressLine1, c.addressLine2, c.postalCode].map((x) => x?.trim()).filter(Boolean).join(", ") ||
    null;

  return {
    id: c.id,
    code: c.code,
    customerName: c.customerName,
    phone: c.phone,
    email: c.email,
    pan: c.pan,
    aadhaar: c.aadhaar,
    address,
    city: c.city,
    state: c.state,
    classification: c.classification,
    totalValue: saleRows.reduce((s, r) => s + r.amount, 0),
    sales: saleRows,
  };
}
