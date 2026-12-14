import { z } from "zod"
import { EDIT_FIELDS } from "./campsite-edit"
import { ADMIN_REPORT_TARGETS, EDIT_REJECT_REASONS, PHOTO_REJECT_REASONS, SUGGESTION_REJECT_REASONS, SUSPEND_DURATIONS } from "@/lib/admin-labels"
import { ADDRESS_MAX, capacityField, descriptionField, FEES, FEE_NOTE_MAX, HOURS_MAX, KINDS, latField, lngField, nameField, NOTE_MAX, phoneField, triState, websiteField } from "@/lib/validation/suggest"
import { CATEGORY_DESCRIPTION_MAX, CATEGORY_NAME_MAX } from "@/lib/forum-limits"
import { CONTENT_MODES } from "@/lib/validation/account"

/** Yönetim eylemleri için Zod şemaları (docs/STAGE-F-CONTRACT.md). */

export const BULK_MAX = 50
export const MOD_REASON_MAX = 500
export const WARN_MIN = 10
export const WARN_MAX = 500
export const SUSPEND_REASON_MIN = 5

const id = z.string({ error: "Geçersiz kimlik." }).regex(/^[a-z0-9]{10,40}$/, "Geçersiz kimlik.")
const optionalReason = z
  .string()
  .trim()
  .max(MOD_REASON_MAX, `Gerekçe en çok ${MOD_REASON_MAX} karakter olabilir.`)
  .optional()
  .transform((v) => v || undefined)

const target = { targetType: z.enum(ADMIN_REPORT_TARGETS, { error: "Geçersiz hedef." }), targetId: id }

export const moderateContentSchema = z.object({
  ...target,
  op: z.enum(["hide", "restore", "delete"], { error: "Geçersiz işlem." }),
  reason: optionalReason,
})

/** Forum konusu taşıma ve kategori formları. */
export const moveTopicSchema = z.object({ topicId: id, categorySlug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Kategori seç.").max(200) })
export const categorySchema = z.object({
  id: z.preprocess((v) => (v === "" ? undefined : v), id.optional()),
  name: z.string().transform((s) => s.replace(/\s+/g, " ").trim()).pipe(z.string().min(3, "Ad en az 3 karakter olmalı.").max(CATEGORY_NAME_MAX, `Ad en çok ${CATEGORY_NAME_MAX} karakter olabilir.`)),
  description: z.string().transform((s) => s.replace(/\s+/g, " ").trim()).pipe(z.string().min(10, "Açıklama en az 10 karakter olmalı.").max(CATEGORY_DESCRIPTION_MAX, `Açıklama en çok ${CATEGORY_DESCRIPTION_MAX} karakter olabilir.`)),
  order: z.string().trim().regex(/^\d{1,3}$/, "Sıra 0 ile 999 arasında bir sayı olmalı.").transform(Number),
})
export const categoryIdSchema = z.object({ id })

/** Şikâyetleri reddet (içerik dokunulmaz) ya da çözüldü olarak kapat. */
export const closeReportsSchema = z.object({ ...target, reason: optionalReason })

export const warnUserSchema = z.object({
  userId: id,
  message: z
    .string({ error: "Uyarı mesajı gerekli." })
    .trim()
    .min(WARN_MIN, `Uyarı en az ${WARN_MIN} karakter olmalı.`)
    .max(WARN_MAX, `Uyarı en çok ${WARN_MAX} karakter olabilir.`),
})

export const suspendUserSchema = z.object({
  userId: id,
  duration: z.enum(SUSPEND_DURATIONS, { error: "Askı süresini seç." }),
  reason: z
    .string({ error: "Gerekçe gerekli." })
    .trim()
    .min(SUSPEND_REASON_MIN, `Gerekçe en az ${SUSPEND_REASON_MIN} karakter olmalı.`)
    .max(MOD_REASON_MAX, `Gerekçe en çok ${MOD_REASON_MAX} karakter olabilir.`),
})

export const unsuspendUserSchema = z.object({ userId: id })

export const setRoleSchema = z.object({ userId: id, role: z.enum(["MEMBER", "MODERATOR", "ADMIN"], { error: "Geçersiz rol." }) })

export const deleteUserSchema = z.object({
  userId: id,
  confirmUsername: z.string({ error: "Kullanıcı adını yaz." }).trim().min(1, "Onay için kullanıcı adını yaz.").max(64),
  contentMode: z.enum(CONTENT_MODES, { error: "İçeriklerin ne olacağını seç." }).default("anonymize"),
})

const ids = z
  .array(id, { error: "Fotoğraf seç." })
  .min(1, "En az bir fotoğraf seç.")
  .max(BULK_MAX, `Tek seferde en çok ${BULK_MAX} fotoğraf işlenebilir.`)
  .transform((a) => [...new Set(a)])

export const approvePhotosSchema = z.object({ ids })
export const rejectPhotosSchema = z.object({ ids, reason: z.enum(PHOTO_REJECT_REASONS, { error: "Red gerekçesini seç." }) })

// ---------------------------------------------------------------------------
// Dilim 2: kamp alanları, birleştirme, öneriler
// ---------------------------------------------------------------------------

const optShort = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} en çok ${max} karakter olabilir.`)
    .transform((v) => v || null)

/**
 * Kamp düzenleme: yalnızca GÖNDERİLEN alanlar uygulanır (action, FormData'da olmayan anahtarı hiç koymaz); gönderilen
 * ve değişen her alan otomatik `lockedFields`'a eklenir. Üç durumlu alanlar "true" | "false" | "" (bilinmiyor).
 * `lat` ve `lng` birlikte gönderilmelidir. Slug değiştirilemez (alan yok).
 */
export const campsiteEditSchema = z
  .object({
    id,
    name: nameField.optional(),
    description: descriptionField.optional(),
    kind: z.enum(KINDS, { error: "Geçersiz tür." }).optional(),
    hasWater: triState.optional(),
    hasElectricity: triState.optional(),
    hasShower: triState.optional(),
    hasToilet: triState.optional(),
    petsAllowed: triState.optional(),
    tentsAllowed: triState.optional(),
    caravansAllowed: triState.optional(),
    nearSea: triState.optional(),
    forested: triState.optional(),
    fee: z.enum(FEES, { error: "Geçersiz ücret bilgisi." }).optional(),
    feeNote: optShort(FEE_NOTE_MAX, "Ücret notu").optional(),
    website: websiteField.optional(),
    phone: phoneField.optional(),
    openingHours: optShort(HOURS_MAX, "Açılış saatleri").optional(),
    capacity: capacityField.optional(),
    address: optShort(ADDRESS_MAX, "Adres").optional(),
    lat: latField.optional(),
    lng: lngField.optional(),
  })
  .refine((v) => (v.lat === undefined) === (v.lng === undefined), { path: ["lat"], message: "Enlem ve boylam birlikte girilmeli." })

export type CampsiteEditInput = z.infer<typeof campsiteEditSchema>

export const campsiteStatusSchema = z.object({ id, status: z.enum(["PUBLISHED", "HIDDEN"], { error: "Geçersiz durum." }) })
export const bulkHideSchema = z.object({
  ids: z.array(id, { error: "Kamp seç." }).min(1, "En az bir kamp seç.").max(BULK_MAX, `Tek seferde en çok ${BULK_MAX} kamp işlenebilir.`).transform((a) => [...new Set(a)]),
})
export const googleMatchSchema = z.object({ id, placeId: z.union([z.string().trim().regex(/^[A-Za-z0-9_-]{10,200}$/, "Geçersiz yer kimliği."), z.literal("")]).transform((v) => v || null) })
export const unlockFieldSchema = z.object({ id, field: z.string({ error: "Alan gerekli." }).trim().min(1).max(40).regex(/^[A-Za-z]+$/, "Geçersiz alan.") })
/** `photoId` boş = otomatik kapak. */
export const coverSchema = z.object({ id, photoId: z.union([id, z.literal("")]).transform((v) => v || null) })

export const mergeSchema = z
  .object({
    keepId: id,
    dropId: id,
    /** Kalacak kamptaki boş alanları diğerinden doldur (varsayılan açık: yalnızca "false"/"0" kapatır). */
    fillEmpty: z.enum(["true", "false", "on", "1", "0", ""]).default("true").transform((v) => v !== "false" && v !== "0"),
  })
  .refine((v) => v.keepId !== v.dropId, { path: ["dropId"], message: "Bir kamp kendisiyle birleştirilemez." })

export const dismissDuplicateSchema = z
  .object({ aId: id, bId: id })
  .refine((v) => v.aId !== v.bId, { path: ["bId"], message: "Geçersiz çift." })

export const approveSuggestionSchema = z.object({ id })
export const approveEditSchema = z.object({ id, fields: z.array(z.enum(EDIT_FIELDS, { error: "Geçersiz alan." })) })
export const rejectEditSchema = z.object({ id, reason: z.enum(EDIT_REJECT_REASONS, { error: "Red gerekçesini seç." }) })
export const rejectSuggestionSchema = z.object({
  id,
  reason: z.enum(SUGGESTION_REJECT_REASONS, { error: "Red gerekçesini seç." }),
  note: optShort(NOTE_MAX, "Not").optional(),
  /** "Zaten var" ise mevcut kampın kimliği (isteğe bağlı). */
  duplicateOfId: z.union([id, z.literal("")]).optional().transform((v) => v || undefined),
})

// ---------------------------------------------------------------------------
// Dilim 3: site metinleri (CMS). Ayrıntılı kurallar (alan sınırları, vurgu, SSS) lib/content/landing-fields.ts'te;
// buradaki şema yalnızca biçim ve kaba boyut korumasıdır.
// ---------------------------------------------------------------------------

export const LANDING_PAYLOAD_MAX = 200_000

export const landingPayloadSchema = z.object({
  values: z.record(z.string().max(100), z.string().max(5000)).refine((o) => Object.keys(o).length <= 200),
  faq: z.array(z.object({ q: z.string().max(2000), a: z.string().max(5000) })).max(50),
  baseUpdatedAt: z.string().max(40).nullable(),
})
