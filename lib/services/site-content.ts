import "server-only"
import { cacheLife, cacheTag } from "next/cache"

import type { LandingContent } from "@/content/landing"
import { assertCan, type AuthzUser } from "@/lib/authz"
import {
  currentValues,
  defaultValue,
  DEFAULT_FAQ,
  LANDING_FIELDS,
  mergeLanding,
  parseOverrides,
  toOverrides,
  validateLandingInput,
  type FaqItem,
  type LandingErrors,
  type LandingInput,
  type LandingOverrides,
} from "@/lib/content/landing-fields"
import { prisma } from "@/lib/db"
import { Prisma } from "@/lib/generated/prisma/client"
import { writeAudit } from "@/lib/services/admin/audit"
import { assertFreshCan } from "@/lib/services/admin/shared"

/**
 * Site metinleri CMS'i (aşama f, dilim 3). Kayıt: `SiteContent` satırı (key = "landing"), yalnızca varsayılandan farklı
 * alanlar. Okuma `"use cache"` + `cacheTag(LANDING_TAG)`; kayıt eylemi `updateTag(LANDING_TAG)` çağırır.
 * Eşzamanlı düzenleme: düzenleyici açıldığındaki `updatedAt` geri gönderilir; arada başka kayıt olduysa `ContentConflictError`.
 */

export const LANDING_KEY = "landing"
export const LANDING_TAG = "site-content:landing"

export class LandingValidationError extends Error {
  constructor(public errors: LandingErrors) {
    super("Geçersiz içerik")
    this.name = "LandingValidationError"
  }
}

export class ContentConflictError extends Error {
  constructor() {
    super("İçerik başka biri tarafından değiştirildi")
    this.name = "ContentConflictError"
  }
}

/**
 * Okuma ve kayıttaki çakışma denetimi AYNI yoldan ($queryRaw) okur: `updatedAt` iki farklı çözümleme yolundan gelirse
 * (ORM ve ham sorgu) sürücü/saat dilimi değişikliğinde ISO karşılaştırması kalıcı sahte çakışma üretebilir.
 */
async function readRow(db: Pick<typeof prisma, "$queryRaw">, key: string, lock = false) {
  const rows = lock
    ? await db.$queryRaw<{ value: Prisma.JsonValue; updatedAt: Date; updatedById: string | null }[]>`
        SELECT "value", "updatedAt", "updatedById" FROM "SiteContent" WHERE "key" = ${key} FOR UPDATE`
    : await db.$queryRaw<{ value: Prisma.JsonValue; updatedAt: Date; updatedById: string | null }[]>`
        SELECT "value", "updatedAt", "updatedById" FROM "SiteContent" WHERE "key" = ${key}`
  return rows[0] ?? null
}

async function readOverrides(key: string): Promise<{ overrides: LandingOverrides; updatedAt: Date | null; updatedById: string | null }> {
  const row = await readRow(prisma, key)
  return { overrides: parseOverrides(row?.value), updatedAt: row?.updatedAt ?? null, updatedById: row?.updatedById ?? null }
}

/** Açılış sayfasının metinleri (varsayılan + CMS farkları). Veritabanına ulaşılamazsa varsayılanlar. */
export async function getLandingContent(): Promise<LandingContent> {
  "use cache"
  cacheTag(LANDING_TAG)
  try {
    const { overrides } = await readOverrides(LANDING_KEY)
    cacheLife("hours")
    return mergeLanding(overrides)
  } catch (err) {
    // Derlemede (sahte DB) ya da kısa bir kesintide varsayılanlar saatlerce takılı kalmasın: kısa ömür.
    // expire ≥ 5 dk: daha kısası önceden oluşturmayı dinamik deliğe çevirir.
    cacheLife({ stale: 30, revalidate: 60, expire: 3600 })
    if (process.env.NEXT_PHASE !== "phase-production-build") console.error("[site-content] okunamadı, varsayılanlar kullanılıyor", err)
    return mergeLanding({ values: {}, faq: null })
  }
}

export type LandingEditorData = LandingInput & {
  defaults: Record<string, string>
  defaultFaq: FaqItem[]
  /** ISO; hiç kaydedilmediyse null. Kayıtta `baseUpdatedAt` olarak geri gönderilir. */
  updatedAt: string | null
  updatedBy: { username: string; displayName: string } | null
}

export async function getLandingEditor(viewer: AuthzUser, key = LANDING_KEY): Promise<LandingEditorData> {
  assertCan(viewer, "site.content.edit")
  const { overrides, updatedAt, updatedById } = await readOverrides(key)
  const by = updatedById ? await prisma.user.findUnique({ where: { id: updatedById }, select: { username: true, displayName: true, status: true } }) : null
  return {
    ...currentValues(overrides),
    defaults: Object.fromEntries(LANDING_FIELDS.map((f) => [f.key, defaultValue(f.key)])),
    defaultFaq: DEFAULT_FAQ,
    updatedAt: updatedAt?.toISOString() ?? null,
    updatedBy: by ? (by.status === "DELETED" ? { username: by.username, displayName: "Silinmiş üye" } : { username: by.username, displayName: by.displayName }) : null,
  }
}

export type SaveLandingResult = LandingInput & { changed: boolean; updatedAt: string | null; tags: string[] }

export async function saveLandingContent(
  actor: AuthzUser,
  input: { content: LandingInput; baseUpdatedAt: string | null; ip?: string | null },
  key = LANDING_KEY,
): Promise<SaveLandingResult> {
  assertCan(actor, "site.content.edit")
  const v = validateLandingInput(input.content)
  if (!v.ok) throw new LandingValidationError(v.errors)
  const next = toOverrides(v.data)

  try {
    return await saveTx(actor, input, key, v.data, next)
  } catch (err) {
    // İlk kayıtta iki yönetici aynı anda oluşturmaya çalışırsa ikincisi benzersiz anahtar hatası alır.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new ContentConflictError()
    throw err
  }
}

function saveTx(actor: AuthzUser, input: { baseUpdatedAt: string | null; ip?: string | null }, key: string, data: LandingInput, next: LandingOverrides): Promise<SaveLandingResult> {
  return prisma.$transaction(async (tx) => {
    await assertFreshCan(tx, actor, "site.content.edit")
    // Satırı kilitle (varsa): iki yönetici aynı anda kaydederse ikincisi güncel `updatedAt` ile karşılaştırılır.
    const row = await readRow(tx, key, true)
    const currentIso = row ? row.updatedAt.toISOString() : null
    if (currentIso !== input.baseUpdatedAt) throw new ContentConflictError()

    const prev = parseOverrides(row?.value)
    const before = currentValues(prev)
    const changedFields = LANDING_FIELDS.filter((f) => before.values[f.key] !== data.values[f.key]).length
    const faqChanged = JSON.stringify(before.faq) !== JSON.stringify(data.faq)
    if (!changedFields && !faqChanged) return { ...data, changed: false, updatedAt: currentIso, tags: [] }

    const now = new Date()
    const value = { values: next.values, faq: next.faq } as unknown as Prisma.InputJsonObject
    if (row) await tx.siteContent.update({ where: { key }, data: { value, updatedById: actor.id, updatedAt: now } })
    else await tx.siteContent.create({ data: { key, value, updatedById: actor.id, updatedAt: now } })
    await writeAudit(tx, {
      actorId: actor.id,
      action: "site_content.update",
      targetType: "SITE_CONTENT",
      targetId: key,
      metadata: { changedFields, faqChanged },
      ip: input.ip,
    })
    return { ...data, changed: true, updatedAt: now.toISOString(), tags: [LANDING_TAG] }
  })
}
