-- Additive DDL: generalize ApprovalRequest to also hold ACTION requests
-- ("please create/do X for me"). Idempotent. No transaction wrapper because
-- ALTER TYPE ... ADD VALUE must not run inside one on older Postgres.
-- Apply:  npx prisma db execute --file scripts/deploy-ddl-action-requests.sql
ALTER TYPE "ApprovalRequestStatus" ADD VALUE IF NOT EXISTS 'IN_PROGRESS';
ALTER TABLE "ApprovalRequest"
  ADD COLUMN IF NOT EXISTS "kind" text NOT NULL DEFAULT 'APPROVAL',
  ADD COLUMN IF NOT EXISTS "requestType" text,
  ADD COLUMN IF NOT EXISTS "subject" text,
  ADD COLUMN IF NOT EXISTS "details" text,
  ADD COLUMN IF NOT EXISTS "resultDocType" text,
  ADD COLUMN IF NOT EXISTS "resultDocId" uuid;
ALTER TABLE "ApprovalRequest" ALTER COLUMN "docType" DROP NOT NULL;
ALTER TABLE "ApprovalRequest" ALTER COLUMN "docId" DROP NOT NULL;
ALTER TABLE "ApprovalRequest" ALTER COLUMN "docLabel" DROP NOT NULL;
ALTER TABLE "ApprovalRequest" ALTER COLUMN "href" DROP NOT NULL;
CREATE INDEX IF NOT EXISTS "ApprovalRequest_kind_idx" ON "ApprovalRequest"("kind");
ALTER TABLE "ApprovalRequest" ADD COLUMN IF NOT EXISTS "refItemId" uuid;
ALTER TABLE "ApprovalRequest" ADD COLUMN IF NOT EXISTS "draft" jsonb;
