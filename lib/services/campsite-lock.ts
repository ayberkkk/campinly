import "server-only"
import type { Prisma } from "@/lib/generated/prisma/client"

/** Kamp artık yayında değil (gizlendi/birleştirildi) ya da yok. */
export class CampsiteGoneError extends Error {}

/**
 * Kamp satırını FOR SHARE kilitler ve YAYINDA olduğunu doğrular. Birleştirme/gizleme (FOR UPDATE) ile yarışan üye yazımları
 * (favori, "kamp yaptım", yorum) ya birleştirmeden ÖNCE tamamlanır ya da sonra reddedilir; birleşen kampa yetim kayıt kalmaz.
 */
export async function lockPublishedCampsite(tx: Prisma.TransactionClient, campsiteId: string): Promise<void> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Campsite" WHERE "id" = ${campsiteId} AND "status" = 'PUBLISHED' FOR SHARE`
  if (rows.length === 0) throw new CampsiteGoneError()
}
