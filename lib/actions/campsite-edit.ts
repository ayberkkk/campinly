"use server"

import { updateTag } from "next/cache"

import { auth } from "@/auth"
import { toAuthzUser } from "@/lib/auth/session-user"
import { can } from "@/lib/authz"
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit"
import {
  CampsiteEditEmptyError,
  CampsiteEditForbiddenError,
  CampsiteEditLinkError,
  CampsiteEditNotFoundError,
  CampsiteEditPendingLimitError,
  CampsiteOwnerLostError,
  submitCampsiteEdit,
} from "@/lib/services/campsite-edit"
import { campsiteEditProposalSchema, EDIT_FIELDS } from "@/lib/validation/campsite-edit"
import type { ActionState } from "./types"

const FIX = "Formda düzeltmen gereken alanlar var."

/**
 * Kamp bilgisini tamamla / düzelt (üye). Alanlar: slug, EDIT_FIELDS, note. Boş = değişiklik yok. Günde 20.
 * Kampın doğrulanmış işletmecisiyse bilgi alanları hemen uygulanır: dönüş `applied: true` (not varsa yine moderatöre gider).
 */
export async function submitCampsiteEditAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values: Record<string, string> = {}
  for (const k of ["slug", ...EDIT_FIELDS, "note"]) {
    const v = formData.get(k)
    values[k] = typeof v === "string" ? v : ""
  }
  const user = toAuthzUser((await auth())?.user)
  if (!user) return { ok: false, message: "Bilgi eklemek için giriş yapmalısın.", values }
  if (!can(user, "campsite.suggest")) return { ok: false, message: "Bilgi ekleyebilmek için e-postanı doğrulamış olmalı ve güncel onaylarını vermiş olmalısın.", values }
  const parsed = campsiteEditProposalSchema.safeParse(values)
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const i of parsed.error.issues) (fieldErrors[i.path.length ? String(i.path[0]) : "_form"] ??= []).push(i.message)
    return { ok: false, message: FIX, fieldErrors, values }
  }
  try {
    const rl = await enforceRateLimit("campsite:edit", user.id)
    if (!rl.ok) return { ok: false, message: rl.message, values }
    const res = await submitCampsiteEdit(user, values.slug, parsed.data, { ip: await getClientIp() })
    if (res.applied) {
      for (const t of res.tags) updateTag(t)
      return { ok: true, applied: true, message: "Güncellendi. Bilgiler kamp sayfasında yayında." + (res.id ? " Notun moderatörlere iletildi." : "") }
    }
    return { ok: true, message: "Moderatörler kontrol ettikten sonra kamp sayfasında görünür. Sonucu bildirim olarak göreceksin." }
  } catch (err) {
    if (err instanceof CampsiteEditEmptyError) return { ok: false, message: "Henüz bir şey değiştirmedin. Bildiğin bir bilgiyi seç ya da not yaz.", values }
    if (err instanceof CampsiteEditLinkError)
      return { ok: false, message: FIX, fieldErrors: Object.fromEntries(err.fields.map((f) => [f, ["Bu alana bağlantı yazılamaz. Adresi “Web sitesi” alanına yaz."]])), values }
    if (err instanceof CampsiteEditNotFoundError) return { ok: false, message: "Bu kamp alanı artık yayında değil.", values }
    if (err instanceof CampsiteEditPendingLimitError) return { ok: false, message: "Bekleyen 20 düzeltmen var. Bunlar incelendikten sonra yenisini gönderebilirsin.", values }
    if (err instanceof CampsiteOwnerLostError) return { ok: false, message: "Artık bu kampın doğrulanmış işletmecisi değilsin. Sayfayı yenileyip bilgiyi öneri olarak gönderebilirsin.", values }
    if (err instanceof CampsiteEditForbiddenError) return { ok: false, message: "Bu işlem için yetkin yok.", values }
    console.error("[submitCampsiteEditAction]", err)
    return { ok: false, message: "Bir şeyler ters gitti. Lütfen daha sonra tekrar dene.", values }
  }
}
