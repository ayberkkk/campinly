"use server"

import { auth } from "@/auth"
import { toAuthzUser } from "@/lib/auth/session-user"
import { can } from "@/lib/authz"
import { enforceRateLimit } from "@/lib/rate-limit"
import { ClaimAlreadyOwnedError, ClaimForbiddenError, ClaimLinkError, ClaimNotFoundError, ClaimPendingLimitError, MAX_PENDING_CLAIMS, submitCampsiteClaim } from "@/lib/services/campsite-claim"
import { CLAIM_FIELDS, claimSchema } from "@/lib/validation/campsite-claim"
import type { ActionState } from "./types"

const FIX = "Formda düzeltmen gereken alanlar var."

/**
 * "Burası benim işletmem" başvurusu (üye). Alanlar: slug, contactName, role (OWNER|MANAGER|STAFF), phone, note (isteğe bağlı), consent ("on").
 * Aynı kamp için bekleyen başvuru varsa yenisi onun yerine geçer. Günde 5.
 */
export async function submitCampsiteClaimAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values: Record<string, string> = {}
  for (const k of CLAIM_FIELDS) {
    const v = formData.get(k)
    values[k] = typeof v === "string" ? v : ""
  }
  const user = toAuthzUser((await auth())?.user)
  if (!user) return { ok: false, message: "Başvurmak için giriş yapmalısın.", values }
  if (!can(user, "campsite.suggest")) return { ok: false, message: "Başvurabilmek için e-postanı doğrulamış olmalı ve güncel onaylarını vermiş olmalısın.", values }
  const parsed = claimSchema.safeParse(values)
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const i of parsed.error.issues) (fieldErrors[i.path.length ? String(i.path[0]) : "_form"] ??= []).push(i.message)
    return { ok: false, message: FIX, fieldErrors, values }
  }
  try {
    const rl = await enforceRateLimit("claim:submit", user.id)
    if (!rl.ok) return { ok: false, message: rl.message, values }
    const res = await submitCampsiteClaim(user, values.slug, parsed.data)
    return {
      ok: true,
      message: res.replaced
        ? "Başvurunu güncelledik. Moderatörler seni arayarak ya da kaynağından bakarak doğrulayacak; sonucu bildirim olarak göreceksin."
        : "Başvurun alındı. Moderatörler seni arayarak ya da kaynağından bakarak doğrulayacak; sonucu bildirim olarak göreceksin.",
    }
  } catch (err) {
    if (err instanceof ClaimNotFoundError) return { ok: false, message: "Bu kamp alanı artık yayında değil.", values }
    if (err instanceof ClaimAlreadyOwnedError)
      return { ok: false, message: err.byViewer ? "Bu kamp zaten senin işletmen olarak doğrulanmış." : "Bu kamp için doğrulanmış bir işletmeci var. Hata olduğunu düşünüyorsan bize ulaş.", values }
    if (err instanceof ClaimPendingLimitError) return { ok: false, message: `Bekleyen ${MAX_PENDING_CLAIMS} başvurun var. Bunlar sonuçlandıktan sonra yenisini gönderebilirsin.`, values }
    if (err instanceof ClaimLinkError) return { ok: false, message: FIX, fieldErrors: { note: ["Nota bağlantı yazılamaz."] }, values }
    if (err instanceof ClaimForbiddenError) return { ok: false, message: "Bu işlem için yetkin yok.", values }
    console.error("[submitCampsiteClaimAction]", err)
    return { ok: false, message: "Bir şeyler ters gitti. Lütfen daha sonra tekrar dene.", values }
  }
}
