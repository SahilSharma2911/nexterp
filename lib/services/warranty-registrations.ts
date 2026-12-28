import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseSort, type ListParams, type ListResponse } from "@/lib/api-list";
import { warrantyExpiry, SALE_COVERAGE } from "@/lib/services/warranty-eligibility";
import { isWarrantyAutoRegister } from "@/lib/services/app-settings";
import type {
  RegisterValues,
  ExtendValues,
  TransferValues,
  WarrantyRegistrationRow,
  WarrantyRegistrationDetail,
} from "@/modules/dms/warranty-registrations/schema";

const SORTABLE = ["certNo", "deliveryDate", "createdAt"] as const;

async function nextCertNo(): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.warrantyRegistration.count();
  return `WRN-${year}-${String(count + 1).padStart(5, "0")}`;
}

// Called at vehicle delivery. Honours the global auto-register setting:
//  - manual mode → does nothing (staff register by hand)
//  - auto mode + an attached plan → issues the plan-based certificate
//  - auto mode + no plan → activates the default sale coverage so the customer
//    is never uncovered (the vehicle then shows a "no formal plan" warning)
// Best-effort: callers run it after the delivery transaction commits, so a
// warranty hiccup never rolls the sale back.
export async function activateWarrantyOnDelivery(
  vehicleId: string,
): Promise<{ mode: "plan" | "default" | "skipped"; certNo?: string }> {
  if (!(await isWarrantyAutoRegister())) return { mode: "skipped" };

  const v = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: {
      warrantyPlanId: true,
      deliveredAt: true,
      dealerId: true,
      customerName: true,
    },
  });
  if (!v) return { mode: "skipped" };

  // Don't double-register.
  const existingReg = await prisma.warrantyRegistration.findFirst({
    where: { vehicleId, status: "ACTIVE" },
    select: { id: true },
  });
  if (existingReg) return { mode: "skipped" };

  const start = v.deliveredAt ?? new Date();

  if (v.warrantyPlanId) {
    const r = await registerFromPlan({
      vehicleId,
      planId: v.warrantyPlanId,
      deliveryDate: start.toISOString(),
    });
    return { mode: "plan", certNo: r.certNo };
  }

  // No plan attached → issue a default "factory warranty" certificate so every
  // delivered vehicle still rolls up to a registration (no loose coverages).
  // Skip if coverages already exist (old data / manual entry).
  const existingCover = await prisma.warranty.count({ where: { vehicleId } });
  if (existingCover > 0) return { mode: "default" };

  const certNo = await nextCertNo();
  const reg = await prisma.warrantyRegistration.create({
    data: {
      certNo,
      vehicleId,
      planId: null,
      dealerId: v.dealerId,
      customerName: v.customerName,
      deliveryDate: start,
      notes: "Default factory warranty — no plan attached at delivery.",
      coverages: {
        create: SALE_COVERAGE.map((c) => ({
          vehicleId,
          component: c.component,
          startDate: start,
          months: c.months,
          kmLimit: c.kmLimit,
          soHThreshold: c.soHThreshold,
          autoRegistered: true,
        })),
      },
    },
  });
  return { mode: "default", certNo: reg.certNo };
}

// Create the master registration + generate a coverage per plan line.
export async function registerFromPlan(
  v: RegisterValues,
): Promise<{ id: string; certNo: string }> {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: v.vehicleId },
    select: { id: true, customerName: true, dealerId: true },
  });
  if (!vehicle) throw new Error("Vehicle not found");

  const active = await prisma.warrantyRegistration.findFirst({
    where: { vehicleId: v.vehicleId, status: "ACTIVE" },
    select: { certNo: true },
  });
  if (active)
    throw new Error(`This vehicle is already registered (${active.certNo}).`);

  const plan = await prisma.warrantyPlan.findUnique({
    where: { id: v.planId },
    include: { coverages: true },
  });
  if (!plan) throw new Error("Warranty plan not found");
  if (plan.coverages.length === 0)
    throw new Error("This plan has no coverage lines.");

  const certNo = await nextCertNo();
  const start = new Date(v.deliveryDate);

  const reg = await prisma.warrantyRegistration.create({
    data: {
      certNo,
      vehicleId: v.vehicleId,
      planId: v.planId,
      dealerId: vehicle.dealerId,
      customerName: vehicle.customerName,
      deliveryDate: start,
      invoiceNo: v.invoiceNo?.trim() || null,
      invoiceDate: v.invoiceDate ? new Date(v.invoiceDate) : null,
      notes: v.notes?.trim() || null,
      coverages: {
        create: plan.coverages.map((c) => ({
          vehicleId: v.vehicleId,
          component: c.component,
          startDate: start,
          months: c.months,
          kmLimit: c.kmLimit,
          soHThreshold: c.soHThreshold,
          autoRegistered: true,
        })),
      },
    },
  });
  return { id: reg.id, certNo };
}

type Row = Prisma.WarrantyRegistrationGetPayload<{
  include: {
    vehicle: { select: { vin: true; model: true; variant: true; color: true } };
    plan: { select: { code: true; name: true } };
    dealer: { select: { name: true } };
    _count: { select: { coverages: true } };
  };
}>;

function toRow(r: Row): WarrantyRegistrationRow {
  return {
    id: r.id,
    certNo: r.certNo,
    vehicleId: r.vehicleId,
    vin: r.vehicle.vin,
    model: r.vehicle.model,
    customerName: r.customerName,
    dealer: r.dealer?.name ?? null,
    planName: r.plan?.name ?? null,
    deliveryDate: r.deliveryDate.toISOString(),
    status: r.status,
    coverageCount: r._count.coverages,
  };
}

export async function listWarrantyRegistrations(
  p: ListParams,
): Promise<ListResponse<WarrantyRegistrationRow>> {
  const where: Prisma.WarrantyRegistrationWhereInput = p.search
    ? {
        OR: [
          { certNo: { contains: p.search, mode: "insensitive" } },
          { customerName: { contains: p.search, mode: "insensitive" } },
          { vehicle: { vin: { contains: p.search, mode: "insensitive" } } },
        ],
      }
    : {};
  const orderBy = parseSort(p.sort, SORTABLE, { createdAt: "desc" });
  const [rows, total] = await Promise.all([
    prisma.warrantyRegistration.findMany({
      where,
      orderBy,
      skip: (p.page - 1) * p.limit,
      take: p.limit,
      include: {
        vehicle: { select: { vin: true, model: true, variant: true, color: true } },
        plan: { select: { code: true, name: true } },
        dealer: { select: { name: true } },
        _count: { select: { coverages: true } },
      },
    }),
    prisma.warrantyRegistration.count({ where }),
  ]);
  return { rows: rows.map(toRow), total, page: p.page, limit: p.limit };
}

export async function getWarrantyRegistration(
  id: string,
): Promise<WarrantyRegistrationDetail | null> {
  const r = await prisma.warrantyRegistration.findUnique({
    where: { id },
    include: {
      vehicle: {
        select: {
          vin: true,
          model: true,
          variant: true,
          color: true,
          status: true,
          deliveredAt: true,
          batterySoH: true,
          customerName: true,
          motorSerial: true,
          batterySerial: true,
          controllerSerial: true,
        },
      },
      plan: {
        select: {
          code: true,
          name: true,
          coverages: { select: { component: true, transferable: true, claimablePct: true } },
        },
      },
      dealer: { select: { name: true, city: true } },
      coverages: {
        orderBy: { component: "asc" },
        include: { extensions: { orderBy: { createdAt: "desc" } } },
      },
      transfers: { orderBy: { transferredAt: "desc" } },
    },
  });
  if (!r) return null;
  // Transferable / claimable% live on the plan's coverage lines — map them onto
  // each component. Auto-registered (no plan) coverages default to transferable
  // + 100% claimable (the sale-coverage default).
  const planCov = new Map(
    (r.plan?.coverages ?? []).map((c) => [c.component, c]),
  );
  return {
    id: r.id,
    certNo: r.certNo,
    status: r.status,
    deliveryDate: r.deliveryDate.toISOString(),
    invoiceNo: r.invoiceNo,
    invoiceDate: r.invoiceDate ? r.invoiceDate.toISOString() : null,
    customerName: r.customerName,
    dealer: r.dealer?.name ?? null,
    dealerCity: r.dealer?.city ?? null,
    planName: r.plan?.name ?? null,
    planCode: r.plan?.code ?? null,
    notes: r.notes,
    createdAt: r.createdAt.toISOString(),
    vehicle: {
      id: r.vehicleId,
      vin: r.vehicle.vin,
      model: r.vehicle.model,
      variant: r.vehicle.variant,
      color: r.vehicle.color,
      status: r.vehicle.status,
      deliveredAt: r.vehicle.deliveredAt ? r.vehicle.deliveredAt.toISOString() : null,
      batterySoH: r.vehicle.batterySoH,
      customerName: r.vehicle.customerName,
      motorSerial: r.vehicle.motorSerial,
      batterySerial: r.vehicle.batterySerial,
      controllerSerial: r.vehicle.controllerSerial,
    },
    coverages: r.coverages.map((c) => {
      const addedMonths = c.extensions.reduce((s, e) => s + e.addedMonths, 0);
      const addedKm = c.extensions.reduce((s, e) => s + (e.addedKm ?? 0), 0);
      const pc = planCov.get(c.component);
      return {
        id: c.id,
        component: c.component,
        startDate: c.startDate.toISOString(),
        months: c.months,
        kmLimit: c.kmLimit,
        soHThreshold: c.soHThreshold,
        status: c.status,
        expiryDate: warrantyExpiry(c.startDate, c.months).toISOString(),
        extendedMonths: addedMonths,
        extendedKm: addedKm,
        transferable: pc?.transferable ?? true,
        claimablePct: pc?.claimablePct ?? 100,
      };
    }),
    transfers: r.transfers.map((t) => ({
      id: t.id,
      fromCustomer: t.fromCustomer,
      toCustomer: t.toCustomer,
      transferredAt: t.transferredAt.toISOString(),
      note: t.note,
    })),
  };
}

// Extend a coverage — record the delta AND lengthen the effective term. The
// extension row preserves the original (PRD: never overwrite silently).
export async function extendCoverage(v: ExtendValues): Promise<void> {
  const cov = await prisma.warranty.findUnique({ where: { id: v.warrantyId } });
  if (!cov) throw new Error("Coverage not found");
  await prisma.$transaction([
    prisma.warrantyExtension.create({
      data: {
        warrantyId: v.warrantyId,
        addedMonths: v.addedMonths,
        addedKm: v.addedKm ?? null,
        reason: v.reason?.trim() || null,
      },
    }),
    prisma.warranty.update({
      where: { id: v.warrantyId },
      data: {
        months: cov.months + v.addedMonths,
        kmLimit:
          v.addedKm != null ? (cov.kmLimit ?? 0) + v.addedKm : cov.kmLimit,
      },
    }),
  ]);
}

// Transfer ownership — record history, update the vehicle's current buyer.
export async function transferRegistration(v: TransferValues): Promise<void> {
  const reg = await prisma.warrantyRegistration.findUnique({
    where: { id: v.registrationId },
    select: { vehicleId: true, customerName: true },
  });
  if (!reg) throw new Error("Registration not found");
  const to = v.toCustomer.trim();
  if (!to) throw new Error("New owner name is required");
  await prisma.$transaction([
    prisma.warrantyTransfer.create({
      data: {
        registrationId: v.registrationId,
        fromCustomer: reg.customerName,
        toCustomer: to,
        note: v.note?.trim() || null,
      },
    }),
    prisma.warrantyRegistration.update({
      where: { id: v.registrationId },
      data: { customerName: to, status: "ACTIVE" },
    }),
    prisma.vehicle.update({
      where: { id: reg.vehicleId },
      data: { customerName: to },
    }),
  ]);
}

export type RegistrationAnalytics = {
  total: number;
  active: number;
  voided: number;
  thisMonth: number;
  coverages: number;
  // Certificates with at least one coverage expiring within the next 30 days.
  expiringSoon: number;
};

// Headline numbers for the registrations list, so the page isn't just a table.
export async function warrantyRegistrationAnalytics(): Promise<RegistrationAnalytics> {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const soonCut = new Date(now);
  soonCut.setDate(soonCut.getDate() + 30);
  const [total, active, voided, thisMonth, coverages, activeCovers] =
    await Promise.all([
      prisma.warrantyRegistration.count(),
      prisma.warrantyRegistration.count({ where: { status: "ACTIVE" } }),
      prisma.warrantyRegistration.count({ where: { status: "VOID" } }),
      prisma.warrantyRegistration.count({ where: { createdAt: { gte: monthStart } } }),
      prisma.warranty.count({ where: { registrationId: { not: null } } }),
      prisma.warranty.findMany({
        where: { status: "ACTIVE", registrationId: { not: null } },
        select: { registrationId: true, startDate: true, months: true },
      }),
    ]);
  // Expiry = startDate + months; flag certs with any cover expiring in ≤30 days.
  const expiringCerts = new Set<string>();
  for (const c of activeCovers) {
    const exp = warrantyExpiry(c.startDate, c.months);
    if (exp >= now && exp <= soonCut && c.registrationId)
      expiringCerts.add(c.registrationId);
  }
  return {
    total,
    active,
    voided,
    thisMonth,
    coverages,
    expiringSoon: expiringCerts.size,
  };
}

// Cancel a registration — void the master certificate and every component
// coverage under it. No stock moves; claims already settled are untouched.
export async function voidRegistration(id: string): Promise<void> {
  const reg = await prisma.warrantyRegistration.findUnique({
    where: { id },
    select: { id: true, status: true },
  });
  if (!reg) throw new Error("Registration not found");
  if (reg.status === "VOID") throw new Error("This warranty is already cancelled");
  await prisma.$transaction([
    prisma.warrantyRegistration.update({
      where: { id },
      data: { status: "VOID" },
    }),
    prisma.warranty.updateMany({
      where: { registrationId: id },
      data: { status: "VOID" },
    }),
  ]);
}
