// CRM system test — drives the running app over real HTTP (proxy, sessions,
// route handlers, services, DB) as every CRM role. Run against a server whose
// DATABASE_URL is a nexterp_test database seeded by scripts/seed-crm-e2e.ts:
//   BASE=http://localhost:3007 CRON_SECRET=… node scripts/crm-system-test.mjs
import pg from "pg";

const BASE = process.env.BASE ?? "http://localhost:3007";
const DB = process.env.TEST_DATABASE_URL;
const PASSWORD = "Test@1234";
let pass = 0;
const failures = [];

function check(name, cond, detail = "") {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { failures.push(`${name} ${detail}`); console.log(`  ✗ ${name} ${detail}`); }
}

class Client {
  constructor(name) { this.name = name; this.cookie = ""; }
  async req(method, path, body, headers = {}) {
    const res = await fetch(BASE + path, {
      method,
      headers: { "Content-Type": "application/json", ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
    });
    const set = res.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0];
    let data = null;
    try { data = await res.json(); } catch { /* non-JSON */ }
    return { status: res.status, data, headers: res.headers };
  }
  get(p) { return this.req("GET", p); }
  post(p, b) { return this.req("POST", p, b); }
  patch(p, b) { return this.req("PATCH", p, b); }
  put(p, b) { return this.req("PUT", p, b); }
  async login(email) {
    const r = await this.req("POST", "/api/auth/login", { email, password: PASSWORD });
    if (r.status !== 200) throw new Error(`login ${email} failed: ${r.status} ${JSON.stringify(r.data)}`);
    return this;
  }
}

const as = async (email) => new Client(email).login(email);

async function main() {
  const db = new pg.Client({ connectionString: DB });
  await db.connect();
  if (!/nexterp_test/.test(DB)) throw new Error("TEST_DATABASE_URL must be nexterp_test");

  const anon = new Client("anon");
  const admin = await as("admin@test.local");
  const central = await as("central@test.local");
  const rm = await as("rm@test.local");
  const ownerA = await as("ownera@test.local");
  const execA = await as("execa@test.local");
  const ownerB = await as("ownerb@test.local");
  const stock = await as("stock@test.local");

  console.log("\n# Security & proxy (PRD §3.3, §25)");
  check("unauthenticated CRM API → 401", (await anon.get("/api/crm/leads")).status === 401);
  check("STOCK role can't read CRM customer data → 403", (await stock.get("/api/crm/customers")).status === 403);
  check("dealer login can't reach ERP APIs → 403", (await ownerA.get("/api/items")).status === 403);
  check("dealer login reaches its CRM → 200", (await ownerA.get("/api/crm/leads")).status === 200);
  check("dealer login can't open network config → 403", (await ownerA.get("/api/crm/pin-codes")).status === 403);
  check("dealer login can't list API keys → 403", (await ownerA.get("/api/crm/api-keys")).status === 403);
  check("dealer login can't see duplicates → 403", (await ownerA.get("/api/crm/duplicates")).status === 403);
  const me = (await execA.get("/api/crm/me")).data;
  check("/crm/me reports a sales exec correctly", me?.level === "sales" && me.canAssignSalesperson === false, JSON.stringify(me));
  check("/crm/me central can configure", (await central.get("/api/crm/me")).data?.canConfigure === true);
  check("dealer CRM page loads (no redirect)", [200].includes((await ownerA.get("/crm/leads")).status));
  check("dealer blocked from CRM settings page (redirect)", [307, 308].includes((await ownerA.get("/crm/settings")).status));

  console.log("\n# Cron & public lead API (PRD §7.3, §9.6)");
  check("cron without secret → 401", (await anon.get("/api/cron/crm-sla")).status === 401);
  const cron = await anon.req("GET", "/api/cron/crm-sla", undefined, { authorization: `Bearer ${process.env.CRON_SECRET}` });
  check("cron with secret → 200", cron.status === 200 && cron.data?.ok === true, JSON.stringify(cron.data));
  const keyRes = await central.post("/api/crm/api-keys", { name: "Website", source: "Website" });
  check("central creates an API key", keyRes.status === 201 && keyRes.data?.key?.startsWith("sk_crm_"));
  const key = keyRes.data?.key;
  const noKey = await anon.post("/api/public/crm/leads", { name: "A", mobile: "9800000001" });
  check("public API without key → 401", noKey.status === 401);
  const pub = await anon.req("POST", "/api/public/crm/leads",
    { name: "Web Lead", mobile: "9800000001", pinCode: "411001", interestedModel: "City", utmSource: "google", externalRef: "form-1" },
    { "x-api-key": key });
  check("public API creates + routes a lead", pub.status === 201 && pub.data?.assignedDealer === "Pune Motors A", JSON.stringify(pub.data));
  check("rate-limit header present", !!pub.headers.get("x-ratelimit-limit"));
  const pub2 = await anon.req("POST", "/api/public/crm/leads", { name: "Web Lead", mobile: "9800000001", externalRef: "form-1" }, { "x-api-key": key });
  check("same externalRef → same lead (idempotent)", pub2.data?.id === pub.data?.id);
  const bad = await anon.req("POST", "/api/public/crm/leads", { name: "", mobile: "1" }, { "x-api-key": key });
  check("public API validates input → 422", bad.status === 422);

  console.log("\n# End-to-end customer journey (PRD §28)");
  const cap = await central.post("/api/crm/leads", { name: "Asha Patil", mobile: "+91 98111 22233", source: "Walk-in", pinCode: "411001", interestedModel: "City", consent: true });
  check("central captures a lead → routed to dealer A", cap.status === 201 && cap.data?.dealer === "Pune Motors A", JSON.stringify(cap.data));
  const leadId = cap.data?.id;
  check("other dealer can't read it (IDOR) → 404", (await ownerB.get(`/api/crm/leads/${leadId}`)).status === 404);
  check("other dealer can't change it → 404", (await ownerB.patch(`/api/crm/leads/${leadId}`, { temperature: "HOT" })).status === 404);
  check("other dealer can't accept it → 404", (await ownerB.post(`/api/crm/leads/${leadId}/respond`, { accept: true })).status === 404);
  check("dealer can't reassign dealers → 403", (await ownerA.post(`/api/crm/leads/${leadId}/assign`, { dealerId: "00000000-0000-0000-0000-000000000000", reason: "x" })).status === 403);
  const acc = await ownerA.post(`/api/crm/leads/${leadId}/respond`, { accept: true });
  check("dealer A accepts", acc.status === 200 && acc.data?.acceptanceStatus === "ACCEPTED");
  const people = (await ownerA.get(`/api/crm/salespeople`)).data ?? [];
  const exec = people.find((p) => p.name === "Exec A");
  check("dealer lists its own salespeople", !!exec);
  check("salesperson assigned", (await ownerA.put(`/api/crm/leads/${leadId}/salesperson`, { userId: exec?.id })).data?.salesperson === "Exec A");
  check("sales exec now sees exactly this lead", (await execA.get("/api/crm/leads")).data?.total === 1);
  const lead = (await execA.get(`/api/crm/leads/${leadId}`)).data;
  const customerId = lead?.customer?.id;
  check("mobile normalised", lead?.customer?.mobile === "9811122233");
  check("LOST without a reason → 422", (await execA.patch(`/api/crm/leads/${leadId}`, { status: "LOST" })).status === 422);
  check("manual CONVERTED → 422", (await execA.patch(`/api/crm/leads/${leadId}`, { status: "CONVERTED" })).status === 422);
  check("activity logged", (await execA.post("/api/crm/activities", { customerId, leadId, type: "CALL", summary: "Called" })).status === 201);
  check("follow-up scheduled", (await execA.post("/api/crm/follow-ups", { leadId, customerId, scheduledAt: new Date(Date.now() + 3600e3).toISOString(), type: "Call" })).status === 201);
  const when = new Date(Date.now() + 2 * 3600e3).toISOString();
  check("test drive scheduled", (await execA.post("/api/crm/test-drives", { customerId, leadId, model: "City", scheduledAt: when, vehicleRef: "DEMO-1" })).status === 201);
  check("double-booked demo vehicle → 409", (await execA.post("/api/crm/test-drives", { customerId, leadId, model: "City", scheduledAt: when, vehicleRef: "demo-1" })).status === 409);
  const tds = (await execA.get(`/api/crm/leads/${leadId}/engagement`)).data?.testDrives ?? [];
  check("complete without feedback → 422", (await execA.patch(`/api/crm/test-drives/${tds[0]?.id}`, { status: "COMPLETED" })).status === 422);
  check("complete with feedback", (await execA.patch(`/api/crm/test-drives/${tds[0]?.id}`, { status: "COMPLETED", feedback: "Great ride", satisfaction: 5 })).status === 200);
  check("lead turned HOT after a 5★ drive", (await execA.get(`/api/crm/leads/${leadId}`)).data?.temperature === "HOT");
  const q = await execA.post("/api/crm/quotations", { customerId, leadId, model: "City", discount: 8000, additionalCharges: 0 });
  check("over-limit quotation goes to approval", q.status === 201 && q.data?.needsApproval === true, JSON.stringify(q.data));
  check("sales exec can't approve → 422", (await execA.patch(`/api/crm/quotations/${q.data?.id}`, { status: "APPROVED" })).status === 422);
  check("dealer owner approves", (await ownerA.patch(`/api/crm/quotations/${q.data?.id}`, { status: "APPROVED" })).status === 200);
  check("quotation shared", (await execA.patch(`/api/crm/quotations/${q.data?.id}`, { status: "SHARED" })).status === 200);
  check("invalid status value → 422", (await execA.patch(`/api/crm/quotations/${q.data?.id}`, { status: "BOGUS" })).status === 422);
  const bk = await execA.post("/api/crm/bookings", { customerId, leadId, quotationId: q.data?.id, model: "City", amount: 10000 });
  check("booking from the approved quote", bk.status === 201, JSON.stringify(bk.data));
  const bookingId = bk.data?.id;
  check("second open booking → 409", (await execA.post("/api/crm/bookings", { customerId, leadId, model: "City", amount: 1 })).status === 409);
  check("confirm without payment → 422", (await execA.patch(`/api/crm/bookings/${bookingId}`, { status: "CONFIRMED" })).status === 422);
  check("payment recorded + confirmed", (await execA.patch(`/api/crm/bookings/${bookingId}`, { paymentStatus: "Token received", status: "CONFIRMED" })).status === 200);
  check("other dealer can't see the booking → 404", (await ownerB.get(`/api/crm/bookings/${bookingId}/fulfilment`)).status === 404);

  // ERP side: a City vehicle of dealer A at the PDI-done stage.
  const dealerA = (await db.query(`select id from "Dealer" where code='DLR-PUNE-A'`)).rows[0].id;
  const vin = `VIN-E2E-${Date.now()}`;
  const v = (await db.query(`insert into "Vehicle"(id, vin, model, status, "dealerId", "updatedAt") values (gen_random_uuid(), $1, 'City', 'PDI_DONE', $2, now()) returning id`, [vin, dealerA])).rows[0].id;
  const pick = await execA.get(`/api/crm/bookings/${bookingId}/vehicle`);
  check("dealer user sees linkable VINs (no ERP access needed)", pick.status === 200 && pick.data?.some?.((x) => x.vin === vin), JSON.stringify(pick.data));
  check("other dealer can't list the booking's VINs → 404", (await ownerB.get(`/api/crm/bookings/${bookingId}/vehicle`)).status === 404);
  const link = await execA.put(`/api/crm/bookings/${bookingId}/vehicle`, { vehicleId: v });
  check("ERP vehicle linked to the booking", link.status === 200 && link.data?.vehicle?.vin === vin, JSON.stringify(link.data));
  const del = await admin.post(`/api/vehicles/${v}/deliver`, { customerName: "Asha Patil" });
  check("ERP delivers the vehicle", del.status === 200, JSON.stringify(del.data));
  const after = (await execA.get(`/api/crm/leads/${leadId}`)).data;
  check("delivery converted the lead", after?.status === "CONVERTED", after?.status);
  const ful = (await execA.get(`/api/crm/bookings/${bookingId}/fulfilment`)).data;
  check("booking completed", ful?.booking?.status === "COMPLETED");
  const c360 = (await execA.get(`/api/crm/customers/${customerId}`)).data;
  check("Customer 360 shows the owned vehicle", c360?.vehicles?.[0]?.vin === vin);
  const comms = (await execA.get(`/api/crm/communications?lead=${leadId}`)).data;
  check("messages log reachable (providers not configured)", Array.isArray(comms?.rows));

  console.log("\n# Dashboards, notifications, region scope (PRD §18–20)");
  check("dealer A sees its notifications", ((await ownerA.get("/api/notifications")).data?.items ?? []).some((n) => n.area === "crm"));
  check("dealer B sees none of A's", ((await ownerB.get("/api/notifications")).data?.items ?? []).every((n) => !/Asha/.test(n.message)));
  const perf = (await central.get("/api/crm/performance")).data;
  const rowA = perf?.dealers?.find((d) => d.dealer === "Pune Motors A");
  check("performance counts dealer A's booking + test drive", rowA?.bookings >= 1 && rowA?.testDrives >= 1, JSON.stringify(rowA));
  check("regional manager sees only region dealers", ((await rm.get("/api/crm/leads")).data?.rows ?? []).every((r) => r.dealer === "Pune Motors A"));
  check("analytics loads for dealer (scoped)", (await ownerB.get("/api/crm/analytics")).status === 200);
  check("calendar loads", (await execA.get("/api/crm/calendar")).status === 200);

  console.log("\n# Dealer approval workflow (PRD §4.2)");
  const nd = await admin.post("/api/dealers", { code: `NEW-${Date.now()}`, partyType: "DEALER", name: "New Dealer", disabled: false });
  const ndId = nd.data?.id;
  check("new dealer created", nd.status === 201 || nd.status === 200, JSON.stringify(nd.data));
  const lc = (await admin.get(`/api/dealers/${ndId}/lifecycle`)).data;
  check("starts as Submitted", lc?.status === "SUBMITTED", JSON.stringify(lc));
  check("dealer login can't run the workflow", (await ownerA.post(`/api/dealers/${ndId}/lifecycle`, { to: "UNDER_REVIEW" })).status === 403);
  check("admin starts review", (await admin.post(`/api/dealers/${ndId}/lifecycle`, { to: "UNDER_REVIEW" })).status === 200);
  check("approve without documents → 422", (await admin.post(`/api/dealers/${ndId}/lifecycle`, { to: "APPROVED" })).status === 422);

  console.log("\n# Customer support tickets (public form + website API)");
  const site = { origin: BASE };
  const asSite = (path, body) => anon.req("POST", path, body, site);
  const ticketBody = { name: "Web Lead", mobile: "9800000001", topic: "CHARGING", subject: "Charger gets hot", consent: true };
  check("support page opens without login", (await fetch(BASE + "/support", { redirect: "manual" })).status === 200);
  check("track page opens without login", (await fetch(BASE + "/support/track", { redirect: "manual" })).status === 200);
  check("public ticket from another site (no key) → 403", (await anon.post("/api/public/support/tickets", ticketBody)).status === 403);
  check("honeypot filled → 422", (await asSite("/api/public/support/tickets", { ...ticketBody, website: "spam" })).status === 422);
  const tk = await asSite("/api/public/support/tickets", ticketBody);
  check("customer raises a ticket from the support page", tk.status === 201 && /^TKT-/.test(tk.data?.ticket ?? ""), JSON.stringify(tk.data));
  const tkApi = await anon.req("POST", "/api/public/support/tickets", { ...ticketBody, topic: "APP", subject: "App won't pair" }, { "x-api-key": key });
  check("website raises a ticket with its API key", tkApi.status === 201, JSON.stringify(tkApi.data));
  const tr = await asSite("/api/public/support/track", { ticket: tk.data?.ticket, mobile: "9800000001" });
  check("customer tracks their ticket", tr.status === 200 && tr.data?.statusLabel === "Received", JSON.stringify(tr.data));
  check("wrong mobile can't see it → 404", (await asSite("/api/public/support/track", { ticket: tk.data?.ticket, mobile: "9000000000" })).status === 404);
  const staffList = (await central.get("/api/crm/complaints")).data;
  const staffRow = staffList?.rows?.find((r) => r.name === tk.data?.ticket);
  check("ticket lands in the CRM with stage + type", !!staffRow?.stage && !!staffRow?.ticketType, JSON.stringify(staffRow));
  const wait = await central.patch(`/api/crm/complaints/${staffRow?.id}`, { status: "WAITING_CUSTOMER", waitingOn: "Photo of the charger label" });
  check("team asks the customer for info (SLA paused)", wait.status === 200 && !!wait.data?.pausedAt, JSON.stringify(wait.data?.status));
  const rep = await asSite("/api/public/support/reply", { ticket: tk.data?.ticket, mobile: "9800000001", message: "Original charger, label says 60V" });
  check("customer replies → back in progress", rep.status === 200 && rep.data?.status === "IN_PROGRESS", JSON.stringify(rep.data));
  const custId = (await db.query(`select id from "CrmCustomer" where mobile = '9800000001'`)).rows[0]?.id;
  check("ticket context loads for the staff form", (await central.get(`/api/crm/complaints/context?customerId=${custId}`)).status === 200);

  await db.end();
  console.log(`\n${pass} passed, ${failures.length} failed`);
  if (failures.length) { console.log("FAILED:\n - " + failures.join("\n - ")); process.exit(1); }
}

main().catch((e) => { console.error(e); process.exit(1); });
