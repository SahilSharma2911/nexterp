-- Production-team scoping: link a PRODUCTION-role user to one production store
-- (WIP warehouse) so their stock view is limited to their own store.
-- Apply by hand on prod before the build (prod has no migration runner).
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "warehouseId" UUID;
