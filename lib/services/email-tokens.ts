import { createHash, randomBytes } from "node:crypto"
import { prisma } from "@/lib/db"
import type { Prisma } from "@/lib/generated/prisma/client"

export type EmailTokenKind = "VERIFY_EMAIL" | "RESET_PASSWORD"

export const TOKEN_TTL_MS: Record<EmailTokenKind, number> = {
  VERIFY_EMAIL: 24 * 60 * 60 * 1000,
  RESET_PASSWORD: 60 * 60 * 1000,
}

/** Aynı anda geçerli kalabilen doğrulama jetonu sayısı. */
export const MAX_LIVE_VERIFY_TOKENS = 3

export function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex")
}

/** Yeni jeton üretir; aynı kullanıcı+türdeki kullanılmamış eski jetonları siler. Ham jetonu döndürür (yalnızca e-postaya). */
export async function createEmailToken(
  userId: string,
  type: EmailTokenKind,
  tx: Prisma.TransactionClient | typeof prisma = prisma,
  opts: {
    /** VERIFY_EMAIL: doğrulanınca User.passwordHash olacak argon2 özeti. */
    pendingPasswordHash?: string | null
    /** Yeniden gönderimde: en son kullanılmamış jetonun bekleyen özetini devral. */
    inheritPending?: boolean
  } = {},
): Promise<string> {
  const raw = randomBytes(32).toString("base64url")
  let pending = opts.pendingPasswordHash ?? null
  if (opts.inheritPending && !pending) {
    const prev = await tx.emailToken.findFirst({
      where: { userId, type, usedAt: null, expiresAt: { gt: new Date() }, pendingPasswordHash: { not: null } },
      orderBy: { createdAt: "desc" },
      select: { pendingPasswordHash: true },
    })
    pending = prev?.pendingPasswordHash ?? null
  }
  // RESET_PASSWORD: tek geçerli jeton (eskiler silinir). VERIFY_EMAIL: en fazla MAX_LIVE_VERIFY_TOKENS
  // jeton birlikte geçerli kalır; her biri KENDİ bekleyen şifresini taşır. Böylece bir saldırganın
  // sonradan yaptığı kayıt denemesi kurbanın kendi bağlantısını geçersiz kılmaz.
  if (type === "RESET_PASSWORD") await tx.emailToken.deleteMany({ where: { userId, type, usedAt: null } })
  await tx.emailToken.create({
    data: {
      userId,
      type,
      tokenHash: hashToken(raw),
      pendingPasswordHash: pending,
      expiresAt: new Date(Date.now() + TOKEN_TTL_MS[type]),
    },
  })
  if (type === "VERIFY_EMAIL") {
    // Sınır aşılırsa en eskiler silinir.
    const live = await tx.emailToken.findMany({
      where: { userId, type, usedAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    })
    const extra = live.slice(MAX_LIVE_VERIFY_TOKENS).map((r) => r.id)
    if (extra.length) await tx.emailToken.deleteMany({ where: { id: { in: extra } } })
  }
  return raw
}

/**
 * Jetonu tek kullanımlık tüketir (atomik: koşullu updateMany). Geçerliyse userId döner.
 * Süresi dolmuş / kullanılmış / bilinmeyen jeton için null.
 */
export async function consumeEmailToken(
  raw: string,
  type: EmailTokenKind,
  tx: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<{ userId: string; pendingPasswordHash: string | null } | null> {
  const tokenHash = hashToken(raw)
  const now = new Date()
  const row = await tx.emailToken.findUnique({ where: { tokenHash } })
  if (!row || row.type !== type || row.usedAt || row.expiresAt <= now) return null
  const res = await tx.emailToken.updateMany({
    where: { id: row.id, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  })
  return res.count === 1 ? { userId: row.userId, pendingPasswordHash: row.pendingPasswordHash } : null
}

/** Süresi dolmuş/kullanılmış jetonları temizler (cron/seed için). */
export async function purgeExpiredEmailTokens(): Promise<number> {
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  const res = await prisma.emailToken.deleteMany({
    where: { OR: [{ expiresAt: { lt: cutoff } }, { usedAt: { lt: cutoff } }] },
  })
  return res.count
}
