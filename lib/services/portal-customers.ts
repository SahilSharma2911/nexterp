import { prisma } from "@/lib/prisma";

// Customer search/create + a dealer's own buyers, for the dealer portal.

export type CustomerSearchResult = {
  id: string;
  customerName: string;
  phone: string | null;
  email: string | null;
  pan: string | null;
  aadhaar: string | null;
  city: string | null;
  state: string | null;
  dealerName: string | null; // which dealer this customer is linked to (if any)
};

// Global search (name / phone / code) across all customers — a buyer may already
// exist in the system (another dealer, or the central CRM), so the dealer can
// reuse them instead of creating a duplicate.
export async function searchCustomersGlobal(q: string): Promise<CustomerSearchResult[]> {
  const term = q.trim();
  if (term.length < 2) return [];
  const rows = await prisma.customer.findMany({
    where: {
      disabled: false,
      OR: [
        { email: { contains: term, mode: "insensitive" } },
        { phone: { contains: term } },
        { customerName: { contains: term, mode: "insensitive" } },
        { pan: { contains: term, mode: "insensitive" } },
        { code: { contains: term, mode: "insensitive" } },
      ],
    },
    orderBy: { customerName: "asc" },
    take: 15,
    select: {
      id: true,
      customerName: true,
      phone: true,
      email: true,
      pan: true,
      aadhaar: true,
      city: true,
      state: true,
      dealerId: true,
    },
  });
  const dealerIds = [...new Set(rows.map((r) => r.dealerId).filter(Boolean))] as string[];
  const dealers = dealerIds.length
    ? await prisma.dealer.findMany({ where: { id: { in: dealerIds } }, select: { id: true, name: true } })
    : [];
  const dealerMap = new Map(dealers.map((d) => [d.id, d.name]));
  return rows.map((r) => ({
    id: r.id,
    customerName: r.customerName,
    phone: r.phone,
    email: r.email,
    pan: r.pan,
    aadhaar: r.aadhaar,
    city: r.city,
    state: r.state,
    dealerName: r.dealerId ? (dealerMap.get(r.dealerId) ?? null) : null,
  }));
}

async function nextCustomerCode() {
  const last = await prisma.customer.findFirst({
    where: { code: { startsWith: "CUST-" } },
    orderBy: { code: "desc" },
    select: { code: true },
  });
  const n = last?.code ? parseInt(last.code.slice(5), 10) || 0 : 0;
  return `CUST-${String(n + 1).padStart(5, "0")}`;
}

export type NewCustomerInput = {
  customerName: string;
  phone?: string | null;
  email?: string | null;
  pan?: string | null;
  aadhaar?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
};

// Create a customer (full KYC for a vehicle sale). A person is identified by
// email / phone, so a match there surfaces a friendly "select them instead" —
// names may repeat.
export async function createPortalCustomer(
  dealerId: string,
  data: NewCustomerInput,
): Promise<CustomerSearchResult> {
  const clean = (x?: string | null) => (x?.trim() ? x.trim() : null);
  const email = clean(data.email);
  const phone = clean(data.phone);

  const dupeOr: { email?: object; phone?: string }[] = [];
  if (email) dupeOr.push({ email: { equals: email, mode: "insensitive" } });
  if (phone) dupeOr.push({ phone });
  if (dupeOr.length) {
    const existing = await prisma.customer.findFirst({
      where: { disabled: false, OR: dupeOr },
      select: { customerName: true },
    });
    if (existing)
      throw new Error(
        `A customer with this ${email ? "email" : "phone"} already exists ("${existing.customerName}") — search and select them instead.`,
      );
  }

  const c = await prisma.customer.create({
    data: {
      code: await nextCustomerCode(),
      customerName: data.customerName.trim(),
      phone,
      email,
      pan: clean(data.pan),
      aadhaar: clean(data.aadhaar),
      addressLine1: clean(data.addressLine1),
      addressLine2: clean(data.addressLine2),
      city: clean(data.city),
      state: clean(data.state),
      postalCode: clean(data.postalCode),
      classification: "Retail",
      currency: "INR",
      dealerId,
      // Dealer-created buyers are usable immediately (no maker-checker on the portal).
      approvalStatus: "APPROVED",
    },
    select: {
      id: true,
      customerName: true,
      phone: true,
      email: true,
      pan: true,
      aadhaar: true,
      city: true,
      state: true,
    },
  });
  return { ...c, dealerName: null };
}

// Customers this dealer has sold a finished product (vehicle) to.
export type DealerCustomerRow = {
  id: string;
  customerName: string;
  phone: string | null;
  city: string | null;
  vehicleCount: number;
  lastDeliveredAt: string | null;
  totalValue: number;
};

export async function getDealerCustomers(dealerId: string): Promise<DealerCustomerRow[]> {
  const vehicles = await prisma.vehicle.findMany({
    where: { dealerId, status: "DELIVERED", customerId: { not: null } },
    select: { customerId: true, deliveredAt: true, sellingRate: true },
  });
  const agg = new Map<string, { count: number; last: Date | null; value: number }>();
  for (const v of vehicles) {
    const id = v.customerId as string;
    const a = agg.get(id) ?? { count: 0, last: null, value: 0 };
    a.count += 1;
    a.value += Number(v.sellingRate ?? 0);
    if (v.deliveredAt && (!a.last || v.deliveredAt > a.last)) a.last = v.deliveredAt;
    agg.set(id, a);
  }
  const ids = [...agg.keys()];
  if (ids.length === 0) return [];
  const customers = await prisma.customer.findMany({
    where: { id: { in: ids } },
    select: { id: true, customerName: true, phone: true, city: true },
  });
  return customers
    .map((c) => {
      const a = agg.get(c.id)!;
      return {
        id: c.id,
        customerName: c.customerName,
        phone: c.phone,
        city: c.city,
        vehicleCount: a.count,
        lastDeliveredAt: a.last ? a.last.toISOString() : null,
        totalValue: a.value,
      };
    })
    .sort((x, y) => (y.lastDeliveredAt ?? "").localeCompare(x.lastDeliveredAt ?? ""));
}

export type DealerCustomerDetail = {
  id: string;
  customerName: string;
  phone: string | null;
  email: string | null;
  pan: string | null;
  aadhaar: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  totalValue: number;
  vehicles: {
    id: string;
    vin: string;
    model: string;
    variant: string | null;
    color: string | null;
    deliveredAt: string | null;
    sellingRate: number;
    warrantyPlanName: string | null;
  }[];
};

// A customer's profile + exactly what THIS dealer sold them (never other dealers').
export async function getDealerCustomerDetail(
  dealerId: string,
  customerId: string,
): Promise<DealerCustomerDetail | null> {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: {
      id: true,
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
      dealerId: true,
    },
  });
  if (!customer) return null;

  const vehicles = await prisma.vehicle.findMany({
    where: { dealerId, customerId, status: "DELIVERED" },
    orderBy: { deliveredAt: "desc" },
    select: {
      id: true,
      vin: true,
      model: true,
      variant: true,
      color: true,
      deliveredAt: true,
      sellingRate: true,
      warrantyPlan: { select: { name: true } },
    },
  });

  // Only reachable if this dealer actually sold to them (or owns the record).
  if (vehicles.length === 0 && customer.dealerId !== dealerId) return null;

  const address =
    [customer.addressLine1, customer.addressLine2, customer.postalCode]
      .map((x) => x?.trim())
      .filter(Boolean)
      .join(", ") || null;
  return {
    id: customer.id,
    customerName: customer.customerName,
    phone: customer.phone,
    email: customer.email,
    pan: customer.pan,
    aadhaar: customer.aadhaar,
    address,
    city: customer.city,
    state: customer.state,
    totalValue: vehicles.reduce((s, v) => s + Number(v.sellingRate ?? 0), 0),
    vehicles: vehicles.map((v) => ({
      id: v.id,
      vin: v.vin,
      model: v.model,
      variant: v.variant,
      color: v.color,
      deliveredAt: v.deliveredAt ? v.deliveredAt.toISOString() : null,
      sellingRate: Number(v.sellingRate ?? 0),
      warrantyPlanName: v.warrantyPlan?.name ?? null,
    })),
  };
}
