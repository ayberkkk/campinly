"use server"

import { auth } from "@/auth"
import { can } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { enforceRateLimit } from "@/lib/rate-limit"
import { OutsideTurkeyError } from "@/lib/services/admin/errors"
import { createSuggestion, SuggestForbiddenError, SuggestLinkError, SuggestPendingLimitError } from "@/lib/services/suggest"
import { SUGGEST_FIELDS, suggestSchema } from "@/lib/validation/suggest"
import type { ActionState } from "./types"

const GENERIC_ERROR = "Bir şeyler ters gitti. Lütfen daha sonra tekrar dene."

/**
 * Kamp önerisi (üye). Alanlar: name, kind (CAMP_SITE|CARAVAN_SITE), lat, lng, hasWater, hasElectricity, hasShower, hasToilet,
 * petsAllowed, tentsAllowed, caravansAllowed, nearSea, forested ("true" | "false" | "" = bilinmiyor), fee (FREE|PAID|UNKNOWN),
 * feeNote, description, website, phone, note (moderatöre not). Günde 5 öneri. Başarıda `{ ok: true, message }`; yönlendirme yok.
 */
export async function suggestCampsiteAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values: Record<string, string> = {}
  for (const k of SUGGEST_FIELDS) {
    const v = formData.get(k)
    values[k] = typeof v === "string" ? v : ""
  }
  const user = toAuthzUser((await auth())?.user)
  if (!user) return { ok: false, message: "Kamp önermek için giriş yapmalısın.", values }
  if (!can(user, "campsite.suggest")) return { ok: false, message: "Kamp önerebilmek için e-postanı doğrulamış olmalı ve güncel onaylarını vermiş olmalısın.", values }
  const parsed = suggestSchema.safeParse(values)
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const i of parsed.error.issues) (fieldErrors[i.path.length ? String(i.path[0]) : "_form"] ??= []).push(i.message)
    return { ok: false, message: "Formda düzeltmen gereken alanlar var.", fieldErrors, values }
  }
  try {
    const rl = await enforceRateLimit("campsite:suggest", user.id)
    if (!rl.ok) return { ok: false, message: rl.message, values }
    await createSuggestion(user, parsed.data)
    return { ok: true, message: "Önerin alındı. Moderatörler inceledikten sonra yayına alınır; sonucu bildirim olarak göreceksin." }
  } catch (err) {
    if (err instanceof SuggestLinkError) {
      const fieldErrors = Object.fromEntries(
        err.fields.map((f) => [f, [f === "website" ? "Web sitesi, birkaç onaylı katkıdan sonra eklenebilir. Şimdilik boş bırak." : "Yeni üyelerin önerilerinde bağlantı olamaz. Birkaç katkıdan sonra bu sınır kalkar."]]),
      )
      return { ok: false, message: "Formda düzeltmen gereken alanlar var.", fieldErrors, values }
    }
    if (err instanceof OutsideTurkeyError) return { ok: false, message: "Formda düzeltmen gereken alanlar var.", fieldErrors: { lat: ["Konum Türkiye sınırları içinde olmalı."] }, values }
    if (err instanceof SuggestPendingLimitError) return { ok: false, message: "Bekleyen 10 önerin var. Bunlar incelendikten sonra yenisini önerebilirsin.", values }
    if (err instanceof SuggestForbiddenError) return { ok: false, message: "Bu işlem için yetkin yok.", values }
    console.error("[suggestCampsiteAction]", err)
    return { ok: false, message: GENERIC_ERROR, values }
  }
}
