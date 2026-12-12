-- DropIndex
DROP INDEX "Campsite_googlePlaceId_idx";

-- CreateIndex
CREATE UNIQUE INDEX "Campsite_googlePlaceId_key" ON "Campsite"("googlePlaceId");

