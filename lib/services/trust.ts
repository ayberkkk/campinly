import "server-only"

import type { Prisma } from "@/lib/generated/prisma/client"
import { prisma } from "@/lib/db"

/**
 * Yeni üye kurallarında (bağlantı yasağı, fotoğraf onayı) kullanılan katkı sayısı.
 * Metinsiz "yalnızca puan" yorumları sayılmaz: birkaç yıldız dokunuşuyla sınır aşılamasın.
 */
export async function trustedPostCount(userId: string, db: Prisma.TransactionClient = prisma): Promise<number> {
  const [user, ratingOnly] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { approvedPostCount: true } }),
    db.review.count({ where: { authorId: userId, status: "PUBLISHED", body: "" } }),
  ])
  return Math.max(0, (user?.approvedPostCount ?? 0) - ratingOnly)
}
