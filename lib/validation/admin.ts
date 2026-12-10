import { z } from "zod"
import { ADMIN_REPORT_TARGETS, PHOTO_REJECT_REASONS, SUSPEND_DURATIONS } from "@/lib/admin-labels"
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
