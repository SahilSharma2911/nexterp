-- Additive deploy DDL: Stock (ProductComponent, WorkOrderItem.warehouseId)
-- + CRM booking pipeline & complaints (Sapna190). Generated via prisma migrate diff.
-- Atomic: a partial failure rolls back cleanly.
BEGIN;
-- CreateEnum
CREATE TYPE "BookingKycStatus" AS ENUM ('PENDING', 'SUBMITTED', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "BookingFinanceStatus" AS ENUM ('NOT_REQUIRED', 'APPLIED', 'UNDER_REVIEW', 'APPROVED', 'DISBURSED', 'REJECTED');

-- CreateEnum
CREATE TYPE "BookingInsuranceStatus" AS ENUM ('PENDING', 'ISSUED');

-- CreateEnum
CREATE TYPE "BookingRegistrationStatus" AS ENUM ('NOT_STARTED', 'APPLIED', 'REGISTERED');

-- CreateEnum
CREATE TYPE "BookingSubsidyStatus" AS ENUM ('NOT_APPLICABLE', 'PENDING', 'APPROVED', 'DISBURSED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ComplaintStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REOPENED');

-- CreateEnum
CREATE TYPE "ComplaintPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- AlterTable
ALTER TABLE "WorkOrderItem" ADD COLUMN     "warehouseId" UUID;

-- AlterTable
ALTER TABLE "CrmCustomer" ADD COLUMN     "preferredChannel" TEXT,
ADD COLUMN     "preferredContactTime" TEXT;

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "downPayment" DECIMAL(18,2),
ADD COLUMN     "financeRef" TEXT,
ADD COLUMN     "financeRemarks" TEXT,
ADD COLUMN     "financeStatus" "BookingFinanceStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
ADD COLUMN     "financier" TEXT,
ADD COLUMN     "handoverChecklist" JSONB,
ADD COLUMN     "insurancePremium" DECIMAL(18,2),
ADD COLUMN     "insuranceStatus" "BookingInsuranceStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "insuranceValidTill" TIMESTAMP(3),
ADD COLUMN     "insurer" TEXT,
ADD COLUMN     "kycIdMasked" TEXT,
ADD COLUMN     "kycIdType" TEXT,
ADD COLUMN     "kycRemarks" TEXT,
ADD COLUMN     "kycStatus" "BookingKycStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "kycVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "kycVerifiedBy" TEXT,
ADD COLUMN     "loanAmount" DECIMAL(18,2),
ADD COLUMN     "paymentMode" TEXT NOT NULL DEFAULT 'CASH',
ADD COLUMN     "policyNo" TEXT,
ADD COLUMN     "registeredAt" TIMESTAMP(3),
ADD COLUMN     "registrationNo" TEXT,
ADD COLUMN     "registrationStatus" "BookingRegistrationStatus" NOT NULL DEFAULT 'NOT_STARTED',
ADD COLUMN     "rtoApplicationNo" TEXT,
ADD COLUMN     "subsidyAmount" DECIMAL(18,2),
ADD COLUMN     "subsidyApplicable" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "subsidyRef" TEXT,
ADD COLUMN     "subsidyScheme" TEXT,
ADD COLUMN     "subsidyStatus" "BookingSubsidyStatus" NOT NULL DEFAULT 'NOT_APPLICABLE';

-- CreateTable
CREATE TABLE "ProductComponent" (
    "id" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "qty" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductComponent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookingDocument" (
    "id" UUID NOT NULL,
    "bookingId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "uploadedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BookingDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CrmComplaint" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "customerId" UUID NOT NULL,
    "dealerId" UUID,
    "vehicleId" UUID,
    "bookingId" UUID,
    "category" TEXT NOT NULL,
    "channel" TEXT,
    "subject" TEXT NOT NULL,
    "description" TEXT,
    "priority" "ComplaintPriority" NOT NULL DEFAULT 'MEDIUM',
    "status" "ComplaintStatus" NOT NULL DEFAULT 'OPEN',
    "assignedToId" UUID,
    "dueAt" TIMESTAMP(3),
    "escalatedAt" TIMESTAMP(3),
    "resolution" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolvedBy" TEXT,
    "closedAt" TIMESTAMP(3),
    "reopenCount" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrmComplaint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CrmComplaintNote" (
    "id" UUID NOT NULL,
    "complaintId" UUID NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'NOTE',
    "body" TEXT NOT NULL,
    "by" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CrmComplaintNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CrmMessageTemplate" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "isEvent" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrmMessageTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProductComponent_productId_idx" ON "ProductComponent"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductComponent_productId_itemId_key" ON "ProductComponent"("productId", "itemId");

-- CreateIndex
CREATE INDEX "BookingDocument_bookingId_idx" ON "BookingDocument"("bookingId");

-- CreateIndex
CREATE UNIQUE INDEX "CrmComplaint_name_key" ON "CrmComplaint"("name");

-- CreateIndex
CREATE INDEX "CrmComplaint_status_idx" ON "CrmComplaint"("status");

-- CreateIndex
CREATE INDEX "CrmComplaint_customerId_idx" ON "CrmComplaint"("customerId");

-- CreateIndex
CREATE INDEX "CrmComplaint_dealerId_idx" ON "CrmComplaint"("dealerId");

-- CreateIndex
CREATE INDEX "CrmComplaintNote_complaintId_idx" ON "CrmComplaintNote"("complaintId");

-- CreateIndex
CREATE UNIQUE INDEX "CrmMessageTemplate_key_key" ON "CrmMessageTemplate"("key");

-- AddForeignKey
ALTER TABLE "ProductComponent" ADD CONSTRAINT "ProductComponent_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductComponent" ADD CONSTRAINT "ProductComponent_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrderItem" ADD CONSTRAINT "WorkOrderItem_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingDocument" ADD CONSTRAINT "BookingDocument_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmComplaint" ADD CONSTRAINT "CrmComplaint_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "CrmCustomer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmComplaint" ADD CONSTRAINT "CrmComplaint_dealerId_fkey" FOREIGN KEY ("dealerId") REFERENCES "Dealer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmComplaint" ADD CONSTRAINT "CrmComplaint_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmComplaintNote" ADD CONSTRAINT "CrmComplaintNote_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "CrmComplaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
