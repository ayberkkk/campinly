import { lockPublishedCampsite } from "@/lib/services/campsite-lock"
import { prisma } from "@/lib/db"
import { evaluateBadges } from "@/lib/services/badges"

export type CampStatus = { favorite: boolean; stayed: boolean }

export async function getCampStatus(userId: string, campsiteId: string): Promise<CampStatus> {
  const [fav, stay] = await Promise.all([
    prisma.favorite.findUnique({ where: { userId_campsiteId_list: { userId, campsiteId, list: "FAVORITE" } }, select: { userId: true } }),
    prisma.campsiteStay.findUnique({ where: { campsiteId_userId: { campsiteId, userId } }, select: { userId: true } }),
  ])
  return { favorite: !!fav, stayed: !!stay }
}

/** Favoriyi aç/kapat. Yeni durumu döndürür. */
export async function setFavorite(userId: string, campsiteId: string, on: boolean): Promise<void> {
  const key = { userId, campsiteId, list: "FAVORITE" as const }
  await prisma.$transaction(async (tx) => {
    if (on) {
      await lockPublishedCampsite(tx, campsiteId)
      await tx.favorite.upsert({ where: { userId_campsiteId_list: key }, create: key, update: {} })
    } else await tx.favorite.deleteMany({ where: key })
  })
}

/** "Burada kamp yaptım" işareti; stayCount'u tutarlı tutar. */
export async function setStayed(userId: string, campsiteId: string, on: boolean): Promise<void> {
  await prisma.$transaction(async (tx) => {
    if (on) await lockPublishedCampsite(tx, campsiteId)
    if (on) await tx.campsiteStay.upsert({ where: { campsiteId_userId: { campsiteId, userId } }, create: { campsiteId, userId }, update: {} })
    else await tx.campsiteStay.deleteMany({ where: { campsiteId, userId } })
    const stayCount = await tx.campsiteStay.count({ where: { campsiteId } })
    await tx.campsite.update({ where: { id: campsiteId }, data: { stayCount } })
  })
  if (on) await evaluateBadges(userId)
}
