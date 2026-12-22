-- Additive DDL: 3-tier item catalogue (Central / Product-level). Idempotent.
-- Apply:  npx prisma db execute --file scripts/deploy-ddl-item-level.sql
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ItemLevel') THEN
    CREATE TYPE "ItemLevel" AS ENUM ('CENTRAL', 'PRODUCT');
  END IF;
END $$;

ALTER TABLE "Item" ADD COLUMN IF NOT EXISTS "itemLevel" "ItemLevel" NOT NULL DEFAULT 'CENTRAL';
ALTER TABLE "Item" ADD COLUMN IF NOT EXISTS "centralItemId" UUID;
ALTER TABLE "Item" ADD COLUMN IF NOT EXISTS "productId" UUID;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Item_centralItemId_fkey') THEN
    ALTER TABLE "Item" ADD CONSTRAINT "Item_centralItemId_fkey"
      FOREIGN KEY ("centralItemId") REFERENCES "Item"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Item_productId_fkey') THEN
    ALTER TABLE "Item" ADD CONSTRAINT "Item_productId_fkey"
      FOREIGN KEY ("productId") REFERENCES "Item"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
