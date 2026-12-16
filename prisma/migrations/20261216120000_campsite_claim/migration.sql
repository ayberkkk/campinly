-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'CLAIM_APPROVED';
ALTER TYPE "NotificationType" ADD VALUE 'CLAIM_REJECTED';

-- CreateEnum
CREATE TYPE "CampsiteClaimStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'REVOKED');

-- CreateEnum
CREATE TYPE "CampsiteClaimRole" AS ENUM ('OWNER', 'MANAGER', 'STAFF');

-- AlterTable
ALTER TABLE "Campsite" ADD COLUMN "ownerId" TEXT;

-- CreateTable
CREATE TABLE "CampsiteClaim" (
    "id" TEXT NOT NULL,
    "campsiteId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "CampsiteClaimStatus" NOT NULL DEFAULT 'PENDING',
    "contactName" TEXT NOT NULL,
    "role" "CampsiteClaimRole" NOT NULL,
    "phone" TEXT NOT NULL,
    "note" TEXT,
    "rejectionReason" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampsiteClaim_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CampsiteClaim_status_createdAt_idx" ON "CampsiteClaim"("status", "createdAt");

-- CreateIndex
CREATE INDEX "CampsiteClaim_campsiteId_idx" ON "CampsiteClaim"("campsiteId");

-- CreateIndex
CREATE INDEX "CampsiteClaim_userId_status_idx" ON "CampsiteClaim"("userId", "status");

-- CreateIndex
CREATE INDEX "Campsite_ownerId_idx" ON "Campsite"("ownerId");

-- AddForeignKey
ALTER TABLE "Campsite" ADD CONSTRAINT "Campsite_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampsiteClaim" ADD CONSTRAINT "CampsiteClaim_campsiteId_fkey" FOREIGN KEY ("campsiteId") REFERENCES "Campsite"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampsiteClaim" ADD CONSTRAINT "CampsiteClaim_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampsiteClaim" ADD CONSTRAINT "CampsiteClaim_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
