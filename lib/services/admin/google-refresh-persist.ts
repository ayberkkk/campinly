import "server-only"
import { prisma, Prisma } from "@/lib/db"
import { writeAudit } from "./audit"
import type { RefreshOutcome, RefreshRow } from "./google-refresh"

/**
 * `--apply` yazma yolu (betik `scripts/refresh-google-place-ids.ts` kullanır). Yalnızca satır hâlâ aynı kimliğe sahipse yazar
 * (yarış: admin arada değiştirdiyse dokunmaz). Değişiklikler AuditLog'a sistem aktörüyle (actorId null) yazılır.
 */
export async function persistRefresh(r: RefreshRow, outcome: RefreshOutcome, fresh: string | null, log?: (msg: string) => void): Promise<void> {
  try {
    await persistInner(r, outcome, fresh)
  } catch (err) {
    // Yeni yer kimliği başka bir kampa bağlıysa (benzersizlik) atla ve raporla; satır olduğu gibi kalır.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      log?.(`Atlandı (${r.id}): yeni Google yeri başka bir kampa zaten bağlı.`)
      return
    }
    throw err
  }
}

async function persistInner(r: RefreshRow, outcome: RefreshOutcome, fresh: string | null): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const now = new Date()
    if (outcome === "same" || outcome === "error") {
      await tx.campsite.updateMany({ where: { id: r.id, googlePlaceId: r.googlePlaceId }, data: { googlePlaceIdCheckedAt: now } })
      return
    }
    const res = await tx.campsite.updateMany({
      where: { id: r.id, googlePlaceId: r.googlePlaceId },
      data: { googlePlaceId: fresh, googlePlaceIdCheckedAt: fresh ? now : null },
    })
    if (res.count === 0) return
    await writeAudit(tx, {
      actorId: null,
      action: fresh ? "campsite.google_match" : "campsite.google_unmatch",
      targetType: "CAMPSITE",
      targetId: r.id,
      metadata: { placeId: fresh ?? r.googlePlaceId, previousPlaceId: fresh ? r.googlePlaceId : undefined, source: "refresh-script" },
    })
  })
}
