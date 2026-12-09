import { z } from "zod"

export const REPLY_MIN = 2
export const REPLY_MAX = 1000
export const REPORT_NOTE_MAX = 500

export const replySchema = z.object({
  body: z
    .string()
    .trim()
    .min(REPLY_MIN, `Yanıt en az ${REPLY_MIN} karakter olmalı.`)
    .max(REPLY_MAX, `Yanıt en çok ${REPLY_MAX} karakter olabilir.`),
})

export const REPORT_REASONS = ["SPAM", "HAKARET", "YANLIS_BILGI", "TELIF", "DIGER"] as const
export type ReportReasonValue = (typeof REPORT_REASONS)[number]

export const REPORT_REASON_LABEL: Record<ReportReasonValue, string> = {
  SPAM: "Spam ya da reklam",
  HAKARET: "Hakaret, taciz ya da nefret söylemi",
  YANLIS_BILGI: "Yanlış ya da yanıltıcı bilgi",
  TELIF: "Telif hakkı ihlali",
  DIGER: "Başka bir sebep",
}

/** Şikâyet edilebilen hedefler (fotoğraf/kamp/üye sonraki aşamalarda eklenecek). */
export const REPORT_TARGETS = ["REVIEW", "REVIEW_REPLY", "FORUM_TOPIC", "FORUM_POST"] as const
export type ReportTargetValue = (typeof REPORT_TARGETS)[number]

export const reportSchema = z
  .object({
    targetType: z.enum(REPORT_TARGETS, { message: "Geçersiz hedef." }),
    targetId: z.string().regex(/^[a-z0-9]{10,40}$/, "Geçersiz hedef."),
    reason: z.enum(REPORT_REASONS, { message: "Bir sebep seç." }),
    note: z.string().trim().max(REPORT_NOTE_MAX, `Not en çok ${REPORT_NOTE_MAX} karakter olabilir.`).optional(),
  })
  .refine((v) => v.reason !== "DIGER" || (v.note?.length ?? 0) >= 5, {
    message: "“Başka bir sebep” seçtiysen kısaca açıkla.",
    path: ["note"],
  })

export type ReportInput = z.infer<typeof reportSchema>
