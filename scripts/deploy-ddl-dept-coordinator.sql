-- Department coordinator: second-in-charge who runs the team's store/resources.
ALTER TABLE "Department" ADD COLUMN IF NOT EXISTS "coordinatorId" uuid;
DO $$ BEGIN
  ALTER TABLE "Department"
    ADD CONSTRAINT "Department_coordinatorId_fkey"
    FOREIGN KEY ("coordinatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS "Department_coordinatorId_idx" ON "Department"("coordinatorId");
