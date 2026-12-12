import { createHash, createHmac, randomBytes, randomInt } from "node:crypto"
import { prisma } from "@/lib/db"
import { getEnv } from "@/lib/env"
import type { Prisma } from "@/lib/generated/prisma/client"

type Db = Prisma.TransactionClient | typeof prisma

export const RESET_TTL_MS = 60 * 60 * 1000
/** E-postadaki 6 haneli kodun ömrü. */
export const CODE_TTL_MS = 5 * 60 * 1000
/** Kodun süresi dolsa da kayıt denemesi (ve bekleyen şifresi) bu kadar saklanır; yeni kod istenebilir. */
export const PENDING_TTL_MS = 24 * 60 * 60 * 1000
/** Kullanıcı başına aynı anda saklanan kayıt denemesi sayısı. */
export const MAX_PENDING = 10

export function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex")
}

// ---------------------------------------------------------------------------
// E-posta doğrulama kodu
//
// Her kayıt denemesi bir satırdır ve KENDİ bekleyen şifresini taşır. Satır kimliği tahmin edilemez ve yalnızca
// denemeyi yapan tarayıcının httpOnly çerezinde durur; kod tek başına işe yaramaz. Böylece başkasının adresiyle
// kayıt açan biri, adres sahibine giden kodla kendi şifresini onaylatamaz.
// ---------------------------------------------------------------------------

/** 6 haneli kod kaba kuvvetle açılabileceği için düz özet değil, anahtarlı özet. */
function hashCode(id: string, code: string): string {
  return createHmac("sha256", getEnv().AUTH_SECRET).update(`verify-email:${id}:${code}`).digest("hex")
}

function newCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0")
}

export function newVerifyId(): string {
  return randomBytes(24).toString("base64url")
}

const oldestAlive = () => new Date(Date.now() - PENDING_TTL_MS)

export async function createVerifyCode(userId: string, pendingPasswordHash: string | null, tx: Db = prisma): Promise<{ id: string; code: string }> {
  const id = newVerifyId()
  const code = newCode()
  await tx.emailToken.create({
    data: { id, userId, type: "VERIFY_EMAIL", tokenHash: hashCode(id, code), pendingPasswordHash, expiresAt: new Date(Date.now() + CODE_TTL_MS) },
  })
  const rows = await tx.emailToken.findMany({ where: { userId, type: "VERIFY_EMAIL" }, orderBy: { createdAt: "desc" }, select: { id: true, createdAt: true } })
  const old = rows.filter((r, i) => i >= MAX_PENDING || r.createdAt < oldestAlive()).map((r) => r.id)
  if (old.length) await tx.emailToken.deleteMany({ where: { id: { in: old } } })
  return { id, code }
}

/** Aynı deneme için yeni kod; önceki kod geçersiz olur. Deneme yoksa ya da 24 saati geçtiyse null. */
export async function renewVerifyCode(id: string): Promise<{ code: string; userId: string } | null> {
  const row = await prisma.emailToken.findUnique({ where: { id }, select: { userId: true } })
  if (!row) return null
  const code = newCode()
  const res = await prisma.emailToken.updateMany({
    where: { id, type: "VERIFY_EMAIL", usedAt: null, createdAt: { gt: oldestAlive() } },
    data: { tokenHash: hashCode(id, code), expiresAt: new Date(Date.now() + CODE_TTL_MS) },
  })
  return res.count === 1 ? { code, userId: row.userId } : null
}

/** Kodu tek kullanımlık tüketir (atomik). */
export async function consumeVerifyCode(id: string, code: string, tx: Db = prisma): Promise<{ userId: string; pendingPasswordHash: string | null } | null> {
  const now = new Date()
  const res = await tx.emailToken.updateMany({
    where: { id, type: "VERIFY_EMAIL", tokenHash: hashCode(id, code), usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  })
  return res.count === 1 ? tx.emailToken.findUnique({ where: { id }, select: { userId: true, pendingPasswordHash: true } }) : null
}

/** Kullanıcının hâlâ saklanan kayıt denemeleri (yeniden eskiye). */
export async function pendingVerifications(userId: string) {
  return prisma.emailToken.findMany({
    where: { userId, type: "VERIFY_EMAIL", usedAt: null, createdAt: { gt: oldestAlive() } },
    orderBy: { createdAt: "desc" },
    select: { id: true, pendingPasswordHash: true, expiresAt: true },
  })
}

// ---------------------------------------------------------------------------
// Şifre sıfırlama bağlantısı
// ---------------------------------------------------------------------------

/** Yeni sıfırlama jetonu; kullanılmamış eskileri siler. Ham jetonu döndürür (yalnızca e-postaya). */
export async function createResetToken(userId: string, tx: Db = prisma): Promise<string> {
  const raw = randomBytes(32).toString("base64url")
  await tx.emailToken.deleteMany({ where: { userId, type: "RESET_PASSWORD", usedAt: null } })
  await tx.emailToken.create({ data: { userId, type: "RESET_PASSWORD", tokenHash: hashToken(raw), expiresAt: new Date(Date.now() + RESET_TTL_MS) } })
  return raw
}

/** Jetonu tek kullanımlık tüketir (atomik: koşullu updateMany). Geçersiz, süresi dolmuş ya da kullanılmışsa null. */
export async function consumeResetToken(raw: string, tx: Db = prisma): Promise<{ userId: string } | null> {
  const tokenHash = hashToken(raw)
  const now = new Date()
  const res = await tx.emailToken.updateMany({ where: { tokenHash, type: "RESET_PASSWORD", usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } })
  return res.count === 1 ? tx.emailToken.findUnique({ where: { tokenHash }, select: { userId: true } }) : null
}

/** Süresi dolmuş/kullanılmış jetonları temizler (cron/seed için). */
export async function purgeExpiredEmailTokens(): Promise<number> {
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  const res = await prisma.emailToken.deleteMany({
    where: { OR: [{ expiresAt: { lt: cutoff } }, { usedAt: { lt: cutoff } }] },
  })
  return res.count
}
