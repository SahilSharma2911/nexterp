// CRM demo data — fills every CRM screen (overview, routing, test drives,
// bookings → delivery, Customer 360, complaints) with a realistic spread of
// customers so the product can be shown end to end.
//
// Everything it creates is tagged and isolated:
//   • dealers DEMO-PUNE / DEMO-NAGPUR / DEMO-JAIPUR on made-up PIN codes 9991xx
//     (real PIN routing is never touched), regions DEMO-WEST / DEMO-NORTH
//   • customers on mobiles 900009900xx, vehicles DEMO-VIN-xx, job cards JOB-DEMO-xx
//
//   Add:     DATABASE_URL=… npx tsx scripts/seed-crm-demo.ts --yes
//   Remove:  DATABASE_URL=… npx tsx scripts/seed-crm-demo.ts --remove --yes
//
// Meant for a local / staging database. Don't run it on the client's live DB.
import { prisma } from "@/lib/prisma";
import { nextCrmCode } from "@/lib/crm-seq";
import { slaDue } from "@/lib/complaint-rules";
import { HANDOVER_ITEMS } from "@/lib/booking-pipeline";

const MOBILE_PREFIX = "900009900";
const DEALERS = [
  { code: "DEMO-PUNE", name: "Demo Motors Pune", city: "Pune", state: "Maharashtra", pin: "999101", region: "DEMO-WEST" },
  { code: "DEMO-NAGPUR", name: "Demo EV Nagpur", city: "Nagpur", state: "Maharashtra", pin: "999102", region: "DEMO-WEST" },
  { code: "DEMO-JAIPUR", name: "Demo Motors Jaipur", city: "Jaipur", state: "Rajasthan", pin: "999103", region: "DEMO-NORTH" },
] as const;
const MODEL = "Seeka City";
const PRICE = 120000;

const ago = (days: number, hours = 0) => new Date(Date.now() - days * 86400_000 - hours * 3600_000);
const inHours = (h: number) => new Date(Date.now() + h * 3600_000);
const allTicked = Object.fromEntries(HANDOVER_ITEMS.map((i) => [i.key, true]));

async function remove() {
  const customers = await prisma.crmCustomer.findMany({ where: { mobile: { startsWith: MOBILE_PREFIX } }, select: { id: true } });
  const ids = customers.map((c) => c.id);
  const byCustomer = { customerId: { in: ids } };
  const leads = (await prisma.lead.findMany({ where: byCustomer, select: { id: true } })).map((l) => l.id);
  await prisma.communicationLog.deleteMany({ where: byCustomer });
  await prisma.crmComplaint.deleteMany({ where: byCustomer });
  await prisma.booking.deleteMany({ where: byCustomer });
  await prisma.quotation.deleteMany({ where: byCustomer });
  await prisma.testDrive.deleteMany({ where: byCustomer });
  await prisma.followUp.deleteMany({ where: byCustomer });
  await prisma.crmActivity.deleteMany({ where: byCustomer });
  await prisma.leadAssignment.deleteMany({ where: { leadId: { in: leads } } });
  await prisma.lead.deleteMany({ where: { id: { in: leads } } });
  await prisma.crmCustomer.deleteMany({ where: { id: { in: ids } } });
  const vehicles = await prisma.vehicle.findMany({ where: { vin: { startsWith: "DEMO-VIN-" } }, select: { id: true } });
  await prisma.jobCard.deleteMany({ where: { vehicleId: { in: vehicles.map((v) => v.id) } } });
  await prisma.vehicle.deleteMany({ where: { id: { in: vehicles.map((v) => v.id) } } });
  const dealers = await prisma.dealer.findMany({ where: { code: { in: DEALERS.map((d) => d.code) } }, select: { id: true } });
  await prisma.dealerPinCode.deleteMany({ where: { dealerId: { in: dealers.map((d) => d.id) } } });
  await prisma.dealer.deleteMany({ where: { id: { in: dealers.map((d) => d.id) } } });
  await prisma.region.deleteMany({ where: { code: { in: ["DEMO-WEST", "DEMO-NORTH"] } } });
  console.log(`Removed CRM demo data: ${ids.length} customers, ${vehicles.length} vehicles, ${dealers.length} dealers.`);
}

async function seed() {
  if (await prisma.dealer.findFirst({ where: { code: "DEMO-PUNE" } })) {
    console.log("CRM demo data is already there. Run with --remove first to start over.");
    return;
  }

  // ── network ──
  const regions: Record<string, string> = {};
  for (const [code, name] of [["DEMO-WEST", "Demo West"], ["DEMO-NORTH", "Demo North"]])
    regions[code] = (await prisma.region.create({ data: { code, name } })).id;
  const dealer: Record<string, string> = {};
  for (const d of DEALERS) {
    const row = await prisma.dealer.create({
      data: { code: d.code, name: d.name, city: d.city, state: d.state, regionId: regions[d.region], lifecycleStatus: "ACTIVE", disabled: false },
    });
    dealer[d.code] = row.id;
    await prisma.dealerPinCode.create({ data: { pinCode: d.pin, dealerId: row.id, isPrimary: true } });
  }

  let mobileN = 0;
  async function customer(name: string, city: string, pin: string, source: string, createdAt: Date, consent = true) {
    mobileN++;
    return prisma.crmCustomer.create({
      data: {
        code: await nextCrmCode("customer"), name, mobile: `${MOBILE_PREFIX}${String(mobileN).padStart(2, "0")}`,
        email: `${name.split(" ")[0].toLowerCase()}@example.com`, city, pinCode: pin, source, consent, createdAt,
        preferredChannel: "WHATSAPP",
      },
    });
  }

  type LeadOpts = {
    status: string; source: string; dealer?: string | null; temperature?: "HOT" | "WARM" | "COLD"; createdAt: Date;
    assign?: "AUTO" | "MANUAL" | "UNASSIGNED"; acceptance?: "PENDING" | "ACCEPTED"; utm?: string; lostReason?: string;
  };
  async function lead(c: { id: string }, o: LeadOpts) {
    const dealerId = o.dealer ? dealer[o.dealer] : null;
    const l = await prisma.lead.create({
      data: {
        name: await nextCrmCode("lead"), customerId: c.id, source: o.source, status: o.status as never,
        temperature: o.temperature ?? null, interestedModel: MODEL, priority: "NORMAL", dealerId,
        acceptanceStatus: dealerId ? (o.acceptance ?? "ACCEPTED") : null,
        assignedAt: dealerId ? new Date(o.createdAt.getTime() + 2 * 60_000) : null,
        acceptedAt: dealerId && o.acceptance !== "PENDING" ? new Date(o.createdAt.getTime() + 25 * 60_000) : null,
        utmSource: o.utm ?? null, lostReason: o.lostReason ?? null, createdAt: o.createdAt,
      },
    });
    await prisma.leadAssignment.create({
      data: {
        leadId: l.id, toDealerId: dealerId, type: o.assign ?? (dealerId ? "AUTO" : "UNASSIGNED"),
        assignedBy: o.assign === "MANUAL" ? "Central team" : "System",
        reason: o.assign === "MANUAL" ? "Customer asked for this dealer" : null,
        response: dealerId && o.acceptance !== "PENDING" ? "ACCEPTED" : null,
        respondedAt: dealerId && o.acceptance !== "PENDING" ? new Date(o.createdAt.getTime() + 25 * 60_000) : null,
        respondedBy: dealerId && o.acceptance !== "PENDING" ? "Dealer owner" : null,
        at: new Date(o.createdAt.getTime() + 2 * 60_000),
      },
    });
    return l;
  }
  const call = (c: { id: string }, l: { id: string }, at: Date, summary: string) =>
    prisma.crmActivity.create({ data: { customerId: c.id, leadId: l.id, type: "CALL", title: "Call", summary, createdBy: "Demo Sales", at } });
  const followUp = (c: { id: string }, l: { id: string }, at: Date, status = "PENDING") =>
    prisma.followUp.create({ data: { customerId: c.id, leadId: l.id, scheduledAt: at, type: "Call", status: status as never } });
  async function testDrive(c: { id: string }, l: { id: string }, d: string, at: Date, done?: { satisfaction: number; feedback: string }) {
    return prisma.testDrive.create({
      data: {
        name: await nextCrmCode("testDrive"), customerId: c.id, leadId: l.id, dealerId: dealer[d], model: MODEL,
        scheduledAt: at, endAt: new Date(at.getTime() + 30 * 60_000), appointmentType: "DEALERSHIP",
        status: done ? "COMPLETED" : "SCHEDULED", satisfaction: done?.satisfaction ?? null, feedback: done?.feedback ?? null,
      },
    });
  }
  async function quote(c: { id: string }, l: { id: string }, d: string, status: string, discount = 3000, createdAt = ago(5)) {
    return prisma.quotation.create({
      data: {
        name: await nextCrmCode("quotation"), customerId: c.id, leadId: l.id, dealerId: dealer[d], model: MODEL,
        discount, total: PRICE - discount, status: status as never, validUntil: inHours(24 * 10), createdAt,
      },
    });
  }
  async function vehicle(n: number, d: string, status: string, deliveredAt?: Date, customerName?: string) {
    return prisma.vehicle.create({
      data: { vin: `DEMO-VIN-${String(n).padStart(2, "0")}`, model: MODEL, status: status as never, dealerId: dealer[d], deliveredAt: deliveredAt ?? null, customerName: customerName ?? null },
    });
  }
  async function booking(c: { id: string }, l: { id: string }, d: string, q: { id: string; total: unknown }, data: Record<string, unknown>) {
    return prisma.booking.create({
      data: {
        name: await nextCrmCode("booking"), customerId: c.id, leadId: l.id, dealerId: dealer[d], quotationId: q.id,
        model: MODEL, amount: 10000, paymentStatus: "Token received", expectedDeliveryAt: inHours(24 * 7), ...data,
      } as never,
    });
  }
  async function complaint(c: { id: string }, d: string, v: { id: string } | null, o: { subject: string; category: string; priority: string; status: string; createdAt: Date; resolution?: string }) {
    const dueAt = slaDue(o.priority, o.createdAt);
    return prisma.crmComplaint.create({
      data: {
        name: await nextCrmCode("complaint"), customerId: c.id, dealerId: dealer[d], vehicleId: v?.id ?? null,
        category: o.category, channel: "CALL", subject: o.subject, priority: o.priority as never, status: o.status as never,
        dueAt, createdBy: "Demo Sales", createdAt: o.createdAt,
        resolution: o.resolution ?? null, resolvedAt: o.resolution ? new Date(o.createdAt.getTime() + 20 * 3600_000) : null,
        resolvedBy: o.resolution ? "Demo Service" : null,
        notes: { create: [{ kind: "STATUS", body: "Complaint registered", by: "Demo Sales", at: o.createdAt }] },
      },
    });
  }

  // 1. Brand-new website lead on a PIN no dealer covers → unassigned queue
  const c1 = await customer("Rohan Mehta", "Lonavala", "999199", "Website", ago(0, 3));
  await lead(c1, { status: "NEW", source: "Website", createdAt: ago(0, 3), utm: "google" });

  // 2. Facebook lead routed to Pune, waiting for the dealer to accept
  const c2 = await customer("Priya Nair", "Pune", "999101", "Facebook Ads", ago(0, 2));
  await lead(c2, { status: "ASSIGNED", source: "Facebook Ads", dealer: "DEMO-PUNE", acceptance: "PENDING", createdAt: ago(0, 2), utm: "facebook" });

  // 3. Contacted, warm — follow-up is overdue
  const c3 = await customer("Arjun Singh", "Pune", "999101", "Google Ads", ago(6));
  const l3 = await lead(c3, { status: "CONTACTED", source: "Google Ads", dealer: "DEMO-PUNE", temperature: "WARM", createdAt: ago(6), utm: "google" });
  await call(c3, l3, ago(5), "Interested, wants range details");
  await followUp(c3, l3, ago(1));

  // 4. Walk-in at Nagpur, test drive later today
  const c4 = await customer("Kavya Iyer", "Nagpur", "999102", "Walk-in", ago(2));
  const l4 = await lead(c4, { status: "TEST_DRIVE_SCHEDULED", source: "Walk-in", dealer: "DEMO-NAGPUR", temperature: "WARM", createdAt: ago(2) });
  await testDrive(c4, l4, "DEMO-NAGPUR", inHours(3));

  // 5. Test drive done, loved it — hot, follow-up today
  const c5 = await customer("Vikram Rao", "Pune", "999101", "Website", ago(9));
  const l5 = await lead(c5, { status: "TEST_DRIVE_COMPLETED", source: "Website", dealer: "DEMO-PUNE", temperature: "HOT", createdAt: ago(9) });
  await testDrive(c5, l5, "DEMO-PUNE", ago(2), { satisfaction: 5, feedback: "Smooth ride, liked the pickup" });
  await followUp(c5, l5, inHours(4));

  // 6. Jaipur — manually assigned by central, quotation shared
  const c6 = await customer("Sneha Patil", "Jaipur", "999103", "Referral", ago(12));
  const l6 = await lead(c6, { status: "QUOTATION_SHARED", source: "Referral", dealer: "DEMO-JAIPUR", assign: "MANUAL", temperature: "WARM", createdAt: ago(12) });
  await testDrive(c6, l6, "DEMO-JAIPUR", ago(8), { satisfaction: 4, feedback: "Wants a better exchange offer" });
  await quote(c6, l6, "DEMO-JAIPUR", "SHARED", 4000, ago(6));

  // 7. Booked on a loan — KYC submitted, waiting for the owner to verify
  const c7 = await customer("Rahul Verma", "Pune", "999101", "Google Ads", ago(15));
  const l7 = await lead(c7, { status: "BOOKING_INITIATED", source: "Google Ads", dealer: "DEMO-PUNE", temperature: "HOT", createdAt: ago(15), utm: "google" });
  await testDrive(c7, l7, "DEMO-PUNE", ago(12), { satisfaction: 5, feedback: "Ready to book" });
  const q7 = await quote(c7, l7, "DEMO-PUNE", "ACCEPTED", 3000, ago(10));
  await booking(c7, l7, "DEMO-PUNE", q7, {
    status: "CONFIRMED", kycStatus: "SUBMITTED", kycIdType: "AADHAAR", kycIdMasked: "XXXX4821",
    paymentMode: "FINANCE", financeStatus: "APPLIED", financier: "HDFC Bank", createdAt: ago(9),
  });

  // 8. Nagpur — KYC ok, loan approved, insured, RTO applied, vehicle passed PDI, handover in progress
  const c8 = await customer("Ananya Gupta", "Nagpur", "999102", "Instagram Ads", ago(18));
  const l8 = await lead(c8, { status: "BOOKING_INITIATED", source: "Instagram Ads", dealer: "DEMO-NAGPUR", temperature: "HOT", createdAt: ago(18), utm: "instagram" });
  const q8 = await quote(c8, l8, "DEMO-NAGPUR", "ACCEPTED", 5000, ago(14));
  const v8 = await vehicle(1, "DEMO-NAGPUR", "PDI_DONE");
  await booking(c8, l8, "DEMO-NAGPUR", q8, {
    status: "CONFIRMED", vehicleId: v8.id, kycStatus: "VERIFIED", kycIdType: "PAN", kycIdMasked: "XXXX234F", kycVerifiedBy: "Demo Owner", kycVerifiedAt: ago(10),
    paymentMode: "FINANCE", financeStatus: "APPROVED", financier: "Bajaj Finance", loanAmount: 80000, downPayment: 35000,
    insuranceStatus: "ISSUED", insurer: "ICICI Lombard", policyNo: "POL-DEMO-008", insurancePremium: 4200,
    registrationStatus: "APPLIED", rtoApplicationNo: "MH31-APP-2211",
    subsidyApplicable: true, subsidyStatus: "APPROVED", subsidyScheme: "PM E-DRIVE", subsidyAmount: 5000,
    handoverChecklist: { keys: true, charger: true, documents: true }, createdAt: ago(13),
  });

  // 9. Pune — everything done: ready for handover
  const c9 = await customer("Karan Malhotra", "Pune", "999101", "Website", ago(22));
  const l9 = await lead(c9, { status: "BOOKING_INITIATED", source: "Website", dealer: "DEMO-PUNE", temperature: "HOT", createdAt: ago(22) });
  const q9 = await quote(c9, l9, "DEMO-PUNE", "ACCEPTED", 2000, ago(18));
  const v9 = await vehicle(2, "DEMO-PUNE", "PDI_DONE");
  await booking(c9, l9, "DEMO-PUNE", q9, {
    status: "CONFIRMED", vehicleId: v9.id, kycStatus: "VERIFIED", kycIdType: "AADHAAR", kycIdMasked: "XXXX7730", kycVerifiedBy: "Demo Owner", kycVerifiedAt: ago(15),
    paymentMode: "CASH", financeStatus: "NOT_REQUIRED",
    insuranceStatus: "ISSUED", insurer: "Tata AIG", policyNo: "POL-DEMO-009", insurancePremium: 3900,
    registrationStatus: "REGISTERED", rtoApplicationNo: "MH12-APP-9921", registrationNo: "MH12XY4321", registeredAt: ago(2),
    subsidyApplicable: true, subsidyStatus: "DISBURSED", subsidyScheme: "PM E-DRIVE", subsidyAmount: 5000,
    handoverChecklist: allTicked, createdAt: ago(17),
  });

  // 10. Delivered 20 days ago, had a periodic service; old complaint resolved
  const c10 = await customer("Meera Joshi", "Pune", "999101", "Walk-in", ago(40));
  const l10 = await lead(c10, { status: "CONVERTED", source: "Walk-in", dealer: "DEMO-PUNE", temperature: "HOT", createdAt: ago(28) });
  const q10 = await quote(c10, l10, "DEMO-PUNE", "ACCEPTED", 3000, ago(26));
  const v10 = await vehicle(3, "DEMO-PUNE", "DELIVERED", ago(20), "Meera Joshi");
  await booking(c10, l10, "DEMO-PUNE", q10, {
    status: "COMPLETED", vehicleId: v10.id, kycStatus: "VERIFIED", kycIdType: "AADHAAR", kycIdMasked: "XXXX1188",
    paymentMode: "CASH", financeStatus: "NOT_REQUIRED", insuranceStatus: "ISSUED", insurer: "HDFC Ergo", policyNo: "POL-DEMO-010",
    registrationStatus: "REGISTERED", registrationNo: "MH12AB9087", registeredAt: ago(21),
    subsidyApplicable: true, subsidyStatus: "DISBURSED", subsidyScheme: "PM E-DRIVE", subsidyAmount: 5000,
    handoverChecklist: allTicked, createdAt: ago(25),
  });
  await prisma.jobCard.create({ data: { name: "JOB-DEMO-01", vehicleId: v10.id, status: "COMPLETED", odometer: 980, total: 1450, complaint: "First free service", serviceDate: ago(5) } as never });
  await complaint(c10, "DEMO-PUNE", v10, {
    subject: "Charger cable loose at socket", category: "CHARGING", priority: "MEDIUM", status: "RESOLVED",
    createdAt: ago(8), resolution: "Charger replaced under warranty",
  });

  // 11. Delivered in Jaipur — open high-priority complaint, already past SLA
  const c11 = await customer("Aditya Kulkarni", "Jaipur", "999103", "Facebook Ads", ago(30));
  const l11 = await lead(c11, { status: "CONVERTED", source: "Facebook Ads", dealer: "DEMO-JAIPUR", temperature: "HOT", createdAt: ago(27), utm: "facebook" });
  const q11 = await quote(c11, l11, "DEMO-JAIPUR", "ACCEPTED", 4000, ago(24));
  const v11 = await vehicle(4, "DEMO-JAIPUR", "DELIVERED", ago(10), "Aditya Kulkarni");
  await booking(c11, l11, "DEMO-JAIPUR", q11, {
    status: "COMPLETED", vehicleId: v11.id, kycStatus: "VERIFIED", paymentMode: "FINANCE", financeStatus: "DISBURSED", financier: "SBI",
    loanAmount: 90000, insuranceStatus: "ISSUED", insurer: "Bajaj Allianz", policyNo: "POL-DEMO-011",
    registrationStatus: "REGISTERED", registrationNo: "RJ14CD5521", registeredAt: ago(11), handoverChecklist: allTicked, createdAt: ago(22),
  });
  await complaint(c11, "DEMO-JAIPUR", v11, {
    subject: "Range dropped to 60 km on full charge", category: "BATTERY", priority: "HIGH", status: "OPEN", createdAt: ago(3),
  });

  // 12. Lost on price
  const c12 = await customer("Pooja Desai", "Nagpur", "999102", "Website", ago(16));
  const l12 = await lead(c12, { status: "LOST", source: "Website", dealer: "DEMO-NAGPUR", temperature: "COLD", createdAt: ago(16), lostReason: "Price too high" });
  await call(c12, l12, ago(14), "Comparing with a competitor's offer");

  // Messages (no provider connected → logged as skipped; two marked sent for the dashboards)
  for (const [c, l, body, status, at] of [
    [c5, l5, "Hi Vikram, thanks for the test drive! Shall we share the on-road price?", "SENT", ago(1)],
    [c9, l9, "Hi Karan, your Seeka City is ready! We'll call to fix the handover.", "SENT", ago(0, 5)],
    [c4, l4, "Hi Kavya, your test drive is confirmed for today.", "SKIPPED", ago(1)],
  ] as const)
    await prisma.communicationLog.create({
      data: { channel: "WHATSAPP", recipient: "—", customerId: c.id, leadId: l.id, body, status, sentBy: "Demo Sales", createdAt: at, sentAt: status === "SENT" ? at : null },
    });

  console.log("CRM demo data added: 3 dealers, 12 customers across the whole journey (leads → test drives → bookings → delivery → service / complaints).");
}

const args = new Set(process.argv.slice(2));
if (!args.has("--yes")) {
  console.error("Refusing without --yes. This writes demo records to the database in DATABASE_URL — use a local / staging DB, not the client's live one.");
  process.exit(1);
}
(args.has("--remove") ? remove() : seed())
  .then(() => process.exit(0))
  .catch((e) => { console.error(e); process.exit(1); });
