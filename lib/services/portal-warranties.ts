import { prisma } from "@/lib/prisma";

// Warranty certificates the dealer has registered (their own sales), for the
// dealer-portal "Warranties" section — mirrors the admin registrations page but
// scoped to this dealer only.

export type DealerWarrantyRow = {
  id: string;
  certNo: string;
  vehicleId: string;
  vin: string;
  model: string;
  variant: string | null;
  customerName: string | null;
  planName: string | null;
  deliveryDate: string;
  status: string;
  coverageCount: number;
};

export async function getDealerWarranties(dealerId: string): Promise<DealerWarrantyRow[]> {
  const rows = await prisma.warrantyRegistration.findMany({
    where: { dealerId },
    orderBy: { createdAt: "desc" },
    include: {
      vehicle: { select: { vin: true, model: true, variant: true } },
      plan: { select: { name: true } },
      _count: { select: { coverages: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    certNo: r.certNo,
    vehicleId: r.vehicleId,
    vin: r.vehicle.vin,
    model: r.vehicle.model,
    variant: r.vehicle.variant,
    customerName: r.customerName,
    planName: r.plan?.name ?? null,
    deliveryDate: r.deliveryDate.toISOString(),
    status: r.status,
    coverageCount: r._count.coverages,
  }));
}

// The active warranty certificate id for one of the dealer's vehicles (for the
// "View warranty certificate" link from the eligibility check). Null if none.
export async function getRegistrationIdForVehicle(
  dealerId: string,
  vehicleId: string,
): Promise<string | null> {
  const reg = await prisma.warrantyRegistration.findFirst({
    where: { vehicleId, dealerId, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  return reg?.id ?? null;
}

export type DealerWarrantyDetail = {
  id: string;
  certNo: string;
  status: string;
  deliveryDate: string;
  customerName: string | null;
  // Full buyer profile (from the delivered vehicle's linked customer, if any).
  customer: {
    name: string;
    phone: string | null;
    email: string | null;
    pan: string | null;
    aadhaar: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
  } | null;
  planName: string | null;
  planDescription: string | null;
  vehicle: { id: string; vin: string; model: string; variant: string | null; color: string | null };
  coverages: {
    component: string;
    startDate: string;
    months: number;
    kmLimit: number | null;
    soHThreshold: number | null;
    status: string;
  }[];
};

export async function getDealerWarrantyDetail(
  dealerId: string,
  id: string,
): Promise<DealerWarrantyDetail | null> {
  const r = await prisma.warrantyRegistration.findFirst({
    // Scoped: only a certificate this dealer registered.
    where: { id, dealerId },
    include: {
      vehicle: { select: { id: true, vin: true, model: true, variant: true, color: true, customerId: true } },
      plan: { select: { name: true, description: true } },
      coverages: {
        orderBy: { component: "asc" },
        select: {
          component: true,
          startDate: true,
          months: true,
          kmLimit: true,
          soHThreshold: true,
          status: true,
        },
      },
    },
  });
  if (!r) return null;

  // Pull the full buyer profile from the vehicle's linked customer.
  const c = r.vehicle.customerId
    ? await prisma.customer.findUnique({
        where: { id: r.vehicle.customerId },
        select: {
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
        },
      })
    : null;
  const address =
    c && [c.addressLine1, c.addressLine2, c.postalCode].some((x) => x?.trim())
      ? [c.addressLine1, c.addressLine2, c.postalCode].map((x) => x?.trim()).filter(Boolean).join(", ")
      : null;

  return {
    id: r.id,
    certNo: r.certNo,
    status: r.status,
    deliveryDate: r.deliveryDate.toISOString(),
    customerName: r.customerName,
    customer: c
      ? {
          name: c.customerName,
          phone: c.phone,
          email: c.email,
          pan: c.pan,
          aadhaar: c.aadhaar,
          address,
          city: c.city,
          state: c.state,
        }
      : null,
    planName: r.plan?.name ?? null,
    planDescription: r.plan?.description ?? null,
    vehicle: {
      id: r.vehicle.id,
      vin: r.vehicle.vin,
      model: r.vehicle.model,
      variant: r.vehicle.variant,
      color: r.vehicle.color,
    },
    coverages: r.coverages.map((c) => ({
      component: c.component,
      startDate: c.startDate.toISOString(),
      months: c.months,
      kmLimit: c.kmLimit,
      soHThreshold: c.soHThreshold,
      status: c.status,
    })),
  };
}
