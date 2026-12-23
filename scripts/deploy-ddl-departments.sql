-- Org structure: generic Departments (Production team now; Service/QC/Finance
-- later) with a manager + members, plus a Distributor -> Dealer parent link.
-- Idempotent. Apply by hand on prod before the build (no migration runner).

-- Department table. accessRole is the login Role every member inherits
-- (Management → ADMIN, Production → PRODUCTION, …). "Role" enum already exists.
CREATE TABLE IF NOT EXISTS "Department" (
  "id"          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "name"        TEXT NOT NULL UNIQUE,
  "accessRole"  "Role" NOT NULL DEFAULT 'PRODUCTION',
  "managerId"   UUID,
  "warehouseId" UUID,
  "disabled"    BOOLEAN NOT NULL DEFAULT false,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- If a prior version created it with "type", converge to accessRole.
ALTER TABLE "Department" ADD COLUMN IF NOT EXISTS "accessRole" "Role" NOT NULL DEFAULT 'PRODUCTION';
ALTER TABLE "Department" DROP COLUMN IF EXISTS "type";

-- Team photo on the department card/detail.
ALTER TABLE "Department" ADD COLUMN IF NOT EXISTS "imageUrl" TEXT;

-- Member link on User + distributor parent on Dealer
ALTER TABLE "User"   ADD COLUMN IF NOT EXISTS "departmentId"        UUID;
ALTER TABLE "Dealer" ADD COLUMN IF NOT EXISTS "parentDistributorId" UUID;

-- Indexes
CREATE INDEX IF NOT EXISTS "User_departmentId_idx"          ON "User"("departmentId");
CREATE INDEX IF NOT EXISTS "Department_managerId_idx"        ON "Department"("managerId");
CREATE INDEX IF NOT EXISTS "Department_warehouseId_idx"      ON "Department"("warehouseId");
CREATE INDEX IF NOT EXISTS "Dealer_parentDistributorId_idx"  ON "Dealer"("parentDistributorId");

-- Foreign keys (guarded so re-runs don't error)
DO $$ BEGIN
  ALTER TABLE "Department" ADD CONSTRAINT "Department_managerId_fkey"
    FOREIGN KEY ("managerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "Department" ADD CONSTRAINT "Department_warehouseId_fkey"
    FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "User" ADD CONSTRAINT "User_departmentId_fkey"
    FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "Dealer" ADD CONSTRAINT "Dealer_parentDistributorId_fkey"
    FOREIGN KEY ("parentDistributorId") REFERENCES "Dealer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
