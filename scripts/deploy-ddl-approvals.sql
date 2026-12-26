-- Additive DDL: ApprovalRequest inbox backbone (maker-checker routing/inbox).
-- Idempotent + atomic. Apply on prod before the build:
--   npx prisma db execute --file scripts/deploy-ddl-approvals.sql
BEGIN;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname='ApprovalRequestStatus') THEN
    CREATE TYPE "ApprovalRequestStatus" AS ENUM ('PENDING','APPROVED','REJECTED','CANCELLED');
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS "ApprovalRequest" (
  "id" uuid PRIMARY KEY,
  "docType" text NOT NULL,
  "docId" uuid NOT NULL,
  "docLabel" text NOT NULL,
  "title" text NOT NULL,
  "area" text NOT NULL,
  "href" text NOT NULL,
  "requestedById" uuid,
  "requestedByName" text,
  "assigneeUserId" uuid,
  "assigneeRole" text,
  "status" "ApprovalRequestStatus" NOT NULL DEFAULT 'PENDING',
  "note" text,
  "decidedById" uuid,
  "decidedByName" text,
  "decidedAt" timestamp(3),
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "ApprovalRequest_docType_docId_key" ON "ApprovalRequest"("docType","docId");
CREATE INDEX IF NOT EXISTS "ApprovalRequest_status_idx" ON "ApprovalRequest"("status");
CREATE INDEX IF NOT EXISTS "ApprovalRequest_assigneeUserId_idx" ON "ApprovalRequest"("assigneeUserId");
CREATE INDEX IF NOT EXISTS "ApprovalRequest_assigneeRole_idx" ON "ApprovalRequest"("assigneeRole");
CREATE INDEX IF NOT EXISTS "ApprovalRequest_requestedById_idx" ON "ApprovalRequest"("requestedById");
COMMIT;
