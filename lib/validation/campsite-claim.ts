import { z } from "zod"

import { CLAIM_REJECT_REASONS } from "@/lib/admin-labels"

/** "Burası benim işletmem" başvuru formu (saf). Telefon ve not yalnızca yönetimde ve başvuranda görünür. */
export const CLAIM_ROLES = ["OWNER", "MANAGER", "STAFF"] as const
export const CLAIM_FIELDS = ["slug", "contactName", "role", "phone", "note", "consent"] as const
export const CLAIM_NAME_MAX = 80
export const CLAIM_NAME_MIN = 3
export const CLAIM_PHONE_MAX = 30
export const CLAIM_NOTE_MAX = 500
export { CLAIM_REJECT_REASONS }

export const claimSchema = z.object({
  contactName: z
    .string({ error: "Adını yaz." })
    .trim()
    .min(CLAIM_NAME_MIN, `Ad soyad en az ${CLAIM_NAME_MIN} karakter olmalı.`)
    .max(CLAIM_NAME_MAX, `Ad soyad en çok ${CLAIM_NAME_MAX} karakter olabilir.`),
  role: z.enum(CLAIM_ROLES, { error: "Rolünü seç." }),
  phone: z
    .string({ error: "Telefon numarası gir." })
    .trim()
    .max(CLAIM_PHONE_MAX, `Telefon en çok ${CLAIM_PHONE_MAX} karakter olabilir.`)
    .refine((v) => /^[0-9\s+()-]+$/.test(v) && v.replace(/\D/g, "").length >= 10, "Alan kodu dahil geçerli bir telefon numarası gir."),
  note: z
    .string()
    .trim()
    .max(CLAIM_NOTE_MAX, `Not en çok ${CLAIM_NOTE_MAX} karakter olabilir.`)
    .transform((v) => v || null),
  consent: z.string().refine((v) => v === "on" || v === "true", "Devam etmek için onaylaman gerekiyor."),
})
export type ClaimInput = z.infer<typeof claimSchema>

const id = z.string({ error: "Geçersiz kimlik." }).regex(/^[a-z0-9]{10,40}$/, "Geçersiz kimlik.")
export const approveClaimSchema = z.object({ id })
export const rejectClaimSchema = z.object({ id, reason: z.enum(CLAIM_REJECT_REASONS, { error: "Red gerekçesini seç." }) })
export const revokeClaimSchema = z.object({ id })
