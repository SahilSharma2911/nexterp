-- Additive DDL: 3-tier item catalogue (Central / Product-level). Idempotent.
-- Apply:  npx prisma db execute --file scripts/deploy-ddl-item-level.sql
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ItemLevel') THEN
    CREATE TYPE "ItemLevel" AS ENUM ('CENTRAL', 'PRODUCT');
  END IF;
END $$;

ALTER TABLE "Item" ADD COLUMN IF NOT EXISTS "itemLevel" "ItemLevel" NOT NULL DEFAULT 'CENTRAL';
ALTER TABLE "Item" ADD COLUMN IF NOT EXISTS "centralItemId" UUID;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Item_centralItemId_fkey') THEN
    ALTER TABLE "Item" ADD CONSTRAINT "Item_centralItemId_fkey"
      FOREIGN KEY ("centralItemId") REFERENCES "Item"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- Many-to-many: a product-level item can belong to several finished Products.
-- Prisma implicit join table for the "ProductItemAssociation" relation.
CREATE TABLE IF NOT EXISTS "_ProductItemAssociation" (
  "A" UUID NOT NULL,
  "B" UUID NOT NULL,
  CONSTRAINT "_ProductItemAssociation_AB_pkey" PRIMARY KEY ("A","B")
);
CREATE INDEX IF NOT EXISTS "_ProductItemAssociation_B_index" ON "_ProductItemAssociation"("B");
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '_ProductItemAssociation_A_fkey') THEN
    ALTER TABLE "_ProductItemAssociation" ADD CONSTRAINT "_ProductItemAssociation_A_fkey"
      FOREIGN KEY ("A") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '_ProductItemAssociation_B_fkey') THEN
    ALTER TABLE "_ProductItemAssociation" ADD CONSTRAINT "_ProductItemAssociation_B_fkey"
      FOREIGN KEY ("B") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
