// Empties the test database with the same helper the test suite uses before
// every test. Refuses to run unless DATABASE_URL points at nexterp_test.
//   DATABASE_URL=…/nexterp_test npx tsx scripts/reset-test-db.ts
import { resetDb } from "../tests/helpers";

if (!/nexterp_test/.test(process.env.DATABASE_URL ?? "")) {
  console.error("Refusing: DATABASE_URL must point at a nexterp_test database");
  process.exit(1);
}
resetDb()
  .then(() => { console.log("Test database emptied."); process.exit(0); })
  .catch((e) => { console.error(e); process.exit(1); });
