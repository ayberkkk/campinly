-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'CAMPSITE_EDIT_APPROVED';
ALTER TYPE "NotificationType" ADD VALUE 'CAMPSITE_EDIT_REJECTED';

-- CreateEnum
CREATE TYPE "CampsiteEditStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "CampsiteEdit" (
    "id" TEXT NOT NULL,
    "campsiteId" TEXT NOT NULL,
    "submittedById" TEXT,
    "changes" JSONB NOT NULL,
    "note" TEXT,
    "status" "CampsiteEditStatus" NOT NULL DEFAULT 'PENDING',
    "rejectionReason" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampsiteEdit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CampsiteEdit_status_createdAt_idx" ON "CampsiteEdit"("status", "createdAt");

-- CreateIndex
CREATE INDEX "CampsiteEdit_campsiteId_idx" ON "CampsiteEdit"("campsiteId");

-- CreateIndex
CREATE INDEX "CampsiteEdit_submittedById_status_idx" ON "CampsiteEdit"("submittedById", "status");

-- AddForeignKey
ALTER TABLE "CampsiteEdit" ADD CONSTRAINT "CampsiteEdit_campsiteId_fkey" FOREIGN KEY ("campsiteId") REFERENCES "Campsite"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampsiteEdit" ADD CONSTRAINT "CampsiteEdit_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampsiteEdit" ADD CONSTRAINT "CampsiteEdit_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
