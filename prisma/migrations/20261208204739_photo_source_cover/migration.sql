-- CreateEnum
CREATE TYPE "PhotoSource" AS ENUM ('USER', 'OFFICIAL', 'ADMIN');

-- AlterTable
ALTER TABLE "Campsite" ADD COLUMN     "coverPhotoId" TEXT;

-- AlterTable
ALTER TABLE "Photo" ADD COLUMN     "credit" TEXT,
ADD COLUMN     "license" TEXT,
ADD COLUMN     "source" "PhotoSource" NOT NULL DEFAULT 'USER',
ALTER COLUMN "uploaderId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "Campsite" ADD CONSTRAINT "Campsite_coverPhotoId_fkey" FOREIGN KEY ("coverPhotoId") REFERENCES "Photo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Üye fotoğrafında yükleyen zorunlu (OFFICIAL/ADMIN için boş olabilir).
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_user_uploader_chk" CHECK ("source" <> 'USER' OR "uploaderId" IS NOT NULL);
