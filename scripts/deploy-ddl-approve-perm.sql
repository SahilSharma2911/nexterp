-- Dynamic maker-checker: who can approve is now a per-(role, area) permission
-- in the Role Access matrix, not hardcoded. Apply before the build.
ALTER TABLE "RolePermission" ADD COLUMN IF NOT EXISTS "canApprove" BOOLEAN NOT NULL DEFAULT false;
