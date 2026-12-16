"use server"

import { updateTag } from "next/cache"

import { can, ForbiddenError, type Action, type AuthzUser, type Role } from "@/lib/authz"
import { prisma } from "@/lib/db"
import { AccountUnavailableError, LastAdminError } from "@/lib/services/account"
import { getLiveActor } from "@/lib/services/admin/actor"
import { InvalidInputError } from "@/lib/services/admin/shared"
import { closeReports, InvalidStateError, moderateContent, NoOpenReportsError, TargetNotFoundError, UnsupportedTargetError } from "@/lib/services/admin/moderation"
import { approvePhotos, rejectPhotos } from "@/lib/services/admin/photos-review"
import { ConfirmMismatchError, deleteUserAsAdmin, setUserRole, suspendUser, unsuspendUser, UserUnavailableError, warnUser } from "@/lib/services/admin/users"
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit"
import { CAMPSITE_STATUS_LABEL, CONTENT_STATE_LABEL, SUGGESTION_REJECT_REASON_LABEL, PHOTO_REJECT_REASON_LABEL, ROLE_LABEL, SUSPEND_DURATION_LABEL } from "@/lib/admin-labels"
import { bulkHideMissing, setCampsiteCover, setCampsiteStatus, unlockCampsiteField, updateCampsite } from "@/lib/services/admin/campsites"
import { findGoogleCandidates, GooglePlaceAlreadyLinkedError, setGooglePlaceId, type GoogleCandidateRow } from "@/lib/services/admin/google-match"
import { GoogleDisabledError, GoogleLimitError } from "@/lib/services/google-places"
import { dismissDuplicate } from "@/lib/services/admin/duplicates"
import { deleteCategory, moveTopic, saveCategory } from "@/lib/services/admin/forum"
import { clearForumGateCache, forgetForumGate } from "@/lib/forum-gate"
import { CampsiteUnavailableError, CategoryInUseError, CategoryNameError, ClaimConflictError, ClaimSelfApprovalError, ClaimStateError, ClaimUserInactiveError, EditSelectionError, MergeError, OutsideTurkeyError, SuggestionStateError } from "@/lib/services/admin/errors"
import { mergeCampsites } from "@/lib/services/admin/merge"
import { approveCampsiteEdit, rejectCampsiteEdit } from "@/lib/services/admin/campsite-edits"
import { approveCampsiteClaim, rejectCampsiteClaim, revokeCampsiteClaim } from "@/lib/services/admin/campsite-claims"
import { approveSuggestion, rejectSuggestion } from "@/lib/services/admin/suggestions"
import {
  LANDING_PAYLOAD_MAX,
  landingPayloadSchema,
  approveEditSchema,
  approveSuggestionSchema,
  bulkHideSchema,
  categoryIdSchema,
  categorySchema,
  moveTopicSchema,
  campsiteEditSchema,
  campsiteStatusSchema,
  coverSchema,
  googleMatchSchema,
  dismissDuplicateSchema,
  mergeSchema,
  rejectEditSchema,
  rejectSuggestionSchema,
  unlockFieldSchema,
  approvePhotosSchema,
  closeReportsSchema,
  deleteUserSchema,
  moderateContentSchema,
  rejectPhotosSchema,
  setRoleSchema,
  suspendUserSchema,
  unsuspendUserSchema,
  warnUserSchema,
} from "@/lib/validation/admin"
import { approveClaimSchema, rejectClaimSchema, revokeClaimSchema } from "@/lib/validation/campsite-claim"
import { ContentConflictError, LandingValidationError, saveLandingContent } from "@/lib/services/site-content"
import type { LandingErrors, LandingInput } from "@/lib/content/landing-fields"
import { CAMP_SET_TAGS } from "@/lib/seo/tags"
import type { ActionState } from "./types"

/**
 * Yönetim eylemleri (aşama f, dilim 1). Hepsi: canlı kullanıcı (rol/askı DB'den) → `can()` → Zod → hız sınırı (`admin:action`)
 * → servis (kendi `can()` + transaction + AuditLog) → `updateTag`. Form alanları her eylemin üstündeki yorumda.
 * Başarıda `{ ok: true, message }`; hatada `{ ok: false, message?, fieldErrors?, values? }`. Hiçbiri yönlendirmez.
 */

const GENERIC_ERROR = "Bir şeyler ters gitti. Lütfen daha sonra tekrar dene."
const FORBIDDEN = "Bu işlem için yetkin yok."

function str(fd: FormData, key: string): string {
  const v = fd.get(key)
  return typeof v === "string" ? v : ""
}

function strs(fd: FormData, key: string): string[] {
  return fd.getAll(key).filter((v): v is string => typeof v === "string" && v !== "")
}

function fieldErrorsOf(error: { issues: { path: PropertyKey[]; message: string }[] }): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const i of error.issues) (out[i.path.length ? String(i.path[0]) : "_form"] ??= []).push(i.message)
  return out
}

const invalid = (error: { issues: { path: PropertyKey[]; message: string }[] }, values?: Record<string, string>): ActionState => ({
  ok: false,
  message: "Lütfen formdaki hataları düzelt.",
  fieldErrors: fieldErrorsOf(error),
  values,
})

function refresh(tags: string[]) {
  for (const t of new Set(tags)) updateTag(t)
}

/** Giriş + yetki kapısı. */
async function gate(action: Action, resource?: Parameters<typeof can>[2]): Promise<{ actor: AuthzUser } | { state: ActionState }> {
  const actor = await getLiveActor()
  if (!actor) return { state: { ok: false, message: "Giriş yapmalısın." } }
  if (!can(actor, action, resource)) return { state: { ok: false, message: FORBIDDEN } }
  return { actor }
}

async function limited(actor: AuthzUser): Promise<ActionState | null> {
  const rl = await enforceRateLimit("admin:action", actor.id)
  return rl.ok ? null : { ok: false, message: rl.message }
}

async function targetUser(userId: string): Promise<{ id: string; role: Role; status: string } | null> {
  return prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, status: true } })
}

function mapError(err: unknown, values?: Record<string, string>): ActionState {
  if (err instanceof ForbiddenError) return { ok: false, message: FORBIDDEN, values }
  if (err instanceof TargetNotFoundError) return { ok: false, message: "İçerik bulunamadı. Şikâyeti kapatabilirsin.", values }
  if (err instanceof UnsupportedTargetError) return { ok: false, message: "Bu hedef türünde içerik eylemi yok; şikâyeti reddedebilir ya da çözüldü olarak kapatabilirsin.", values }
  if (err instanceof InvalidStateError) {
    const msg = err.state === "DELETED" ? "İçerik zaten silinmiş." : err.state === "HIDDEN" ? "İçerik zaten gizli." : err.state === "PENDING" ? "İçerik onay bekliyor." : "İçerik şu anda bu işleme uygun değil."
    return { ok: false, message: `${msg} Sayfayı yenile.`, values }
  }
  if (err instanceof CategoryInUseError) return { ok: false, message: "Bu kategoride konu kaydı var (gizli ya da silinmiş olabilir); silinemez. Konuları önce başka kategoriye taşı.", values }
  if (err instanceof CategoryNameError) return { ok: false, fieldErrors: { name: [err.message] }, values }
  if (err instanceof NoOpenReportsError) return { ok: false, message: "Bu hedef için açık şikâyet kalmadı. Sayfayı yenile.", values }
  if (err instanceof CampsiteUnavailableError) return { ok: false, message: "Kamp bulunamadı ya da bu işlem artık uygulanamaz. Sayfayı yenile.", values }
  if (err instanceof OutsideTurkeyError) return { ok: false, fieldErrors: { lat: ["Konum Türkiye sınırları içinde olmalı."] }, values }
  if (err instanceof SuggestionStateError) return { ok: false, message: "Bu öneri artık bekleyenler arasında değil. Sayfayı yenile.", values }
  if (err instanceof ClaimStateError) return { ok: false, message: "Bu başvuru artık bu işleme uygun değil. Sayfayı yenile.", values }
  if (err instanceof ClaimConflictError) return { ok: false, message: "Bu kampın bu arada bir işletmecisi oldu. Sayfayı yenile; bu başvuru reddedilmiş olabilir.", values }
  if (err instanceof ClaimSelfApprovalError) return { ok: false, message: "Kendi başvurunu onaylayamazsın; başka bir yönetici onaylamalı.", values }
  if (err instanceof ClaimUserInactiveError) return { ok: false, message: "Başvuran üye artık aktif değil ya da e-postası doğrulanmamış; onaylanamaz. Başvuruyu reddedebilirsin.", values }
  if (err instanceof EditSelectionError) return { ok: false, message: "Uygulanacak en az bir bilgi seç ya da düzeltmeyi reddet.", values }
  if (err instanceof MergeError) {
    const m = { same: "Bir kamp kendisiyle birleştirilemez.", merged: "Kamplardan biri zaten birleştirilmiş.", status: "Reddedilmiş ya da onay bekleyen bir kamp birleştirilemez.", missing: "Kamp bulunamadı." }
    return { ok: false, message: m[err.code], values }
  }
  if (err instanceof InvalidInputError) return { ok: false, message: "Geçersiz istek.", values }
  if (err instanceof LastAdminError) return { ok: false, message: "Tek aktif yönetici olduğu için bu işlem yapılamaz. Önce başka bir yöneticiyi yetkilendir.", values }
  if (err instanceof UserUnavailableError || err instanceof AccountUnavailableError) return { ok: false, message: "Üye bulunamadı ya da bu işlem artık uygulanamaz.", values }
  if (err instanceof ConfirmMismatchError) return { ok: false, fieldErrors: { confirmUsername: ["Kullanıcı adı eşleşmiyor."] }, values }
  console.error("[admin action]", err)
  return { ok: false, message: GENERIC_ERROR, values }
}

// ---------------------------------------------------------------------------
// Şikâyet kuyruğu ve içerik
// ---------------------------------------------------------------------------

/**
 * Gizle / yeniden yayınla / sil. Alanlar: targetType (REVIEW | REVIEW_REPLY | FORUM_TOPIC | FORUM_POST | PHOTO), targetId,
 * op ("hide" | "restore" | "delete"), reason (isteğe bağlı, ≤500). Gizle/sil hedefin tüm açık şikâyetlerini kapatır.
 */
export async function moderateContentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = { targetType: str(formData, "targetType"), targetId: str(formData, "targetId"), op: str(formData, "op"), reason: str(formData, "reason") }
  const parsed = moderateContentSchema.safeParse(values)
  const op = parsed.success ? parsed.data.op : values.op
  const g = await gate(op === "delete" ? "content.delete" : "content.hide")
  if ("state" in g) return g.state
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    const res = await moderateContent(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh(res.tags)
    // Gizlenen/silinen konu hemen gerçek 404 versin (ya da geri gelsin)
    if (parsed.data.targetType === "FORUM_TOPIC" || parsed.data.targetType === "FORUM_POST") clearForumGateCache()
    const closed = res.resolvedReports > 0 ? ` ${res.resolvedReports} şikâyet kapandı.` : ""
    const verb = parsed.data.op === "hide" ? "gizlendi" : parsed.data.op === "restore" ? "yeniden yayınlandı" : "silindi"
    return { ok: true, message: `İçerik ${verb} (${CONTENT_STATE_LABEL[res.state].toLowerCase()}).${closed}` }
  } catch (err) {
    return mapError(err, values)
  }
}

/** Konuyu başka kategoriye taşır. Alanlar: topicId, categorySlug. Eski adres yenisine yönlenir. */
export async function moveTopicAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = { topicId: str(formData, "topicId"), categorySlug: str(formData, "categorySlug") }
  const g = await gate("topic.move")
  if ("state" in g) return g.state
  const parsed = moveTopicSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    const res = await moveTopic(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh(res.tags)
    for (const path of [res.from, res.to]) {
      const [cat, topic] = path.split("/")
      forgetForumGate(cat, topic)
    }
    return { ok: true, message: res.moved ? `Konu ${res.categoryName} kategorisine taşındı.` : "Konu zaten bu kategoride." }
  } catch (err) {
    return mapError(err, values)
  }
}

/** Forum kategorisi açar ya da düzenler. Alanlar: id (düzenlemede), name, description, order. */
export async function saveCategoryAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = { id: str(formData, "id"), name: str(formData, "name"), description: str(formData, "description"), order: str(formData, "order") }
  const g = await gate("forum.category.manage")
  if ("state" in g) return g.state
  const parsed = categorySchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    const res = await saveCategory(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh(res.tags)
    forgetForumGate(res.slug, null)
    return { ok: true, message: res.created ? "Kategori açıldı." : "Kategori kaydedildi." }
  } catch (err) {
    return mapError(err, values)
  }
}

/** Konusu olmayan kategoriyi siler. Alan: id. */
export async function deleteCategoryAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("forum.category.manage")
  if ("state" in g) return g.state
  const parsed = categoryIdSchema.safeParse({ id: str(formData, "id") })
  if (!parsed.success) return invalid(parsed.error)
  const rl = await limited(g.actor)
  if (rl) return rl
  try {
    const res = await deleteCategory(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh(res.tags)
    forgetForumGate(res.slug, null)
    return { ok: true, message: "Kategori silindi." }
  } catch (err) {
    return mapError(err)
  }
}

async function closeAction(mode: "dismiss" | "resolve", formData: FormData): Promise<ActionState> {
  const values = { targetType: str(formData, "targetType"), targetId: str(formData, "targetId"), reason: str(formData, "reason") }
  const g = await gate("report.handle")
  if ("state" in g) return g.state
  const parsed = closeReportsSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    const res = await closeReports(g.actor, { ...parsed.data, mode, ip: await getClientIp() })
    refresh(res.tags)
    return { ok: true, message: mode === "dismiss" ? `${res.closed} şikâyet reddedildi; içerik olduğu gibi kaldı.` : `${res.closed} şikâyet çözüldü olarak kapatıldı.` }
  } catch (err) {
    return mapError(err, values)
  }
}

/** Şikâyetleri reddet (içerik dokunulmaz). Alanlar: targetType, targetId, reason (isteğe bağlı). */
export async function dismissReportsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return closeAction("dismiss", formData)
}

/** "Çözüldü olarak kapat" (USER / CAMPSITE hedefleri ve hedefi kalmamış kayıtlar). Alanlar: targetType, targetId, reason. */
export async function resolveReportsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return closeAction("resolve", formData)
}

// ---------------------------------------------------------------------------
// Fotoğraf onayı
// ---------------------------------------------------------------------------

function bulkMessage(done: number, skipped: number, doneText: string): string {
  const skip = skipped > 0 ? ` ${skipped} fotoğraf atlandı (başkası işlemiş ya da bulunamadı).` : ""
  return done > 0 ? `${done} fotoğraf ${doneText}.${skip}` : `Hiçbir fotoğraf işlenmedi.${skip}`
}

/** Onayla (tekli ya da toplu, en çok 50). Alan: ids (birden çok `ids` alanı). */
export async function approvePhotosAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("content.hide")
  if ("state" in g) return g.state
  const parsed = approvePhotosSchema.safeParse({ ids: strs(formData, "ids") })
  if (!parsed.success) return invalid(parsed.error)
  const rl = await limited(g.actor)
  if (rl) return rl
  try {
    const res = await approvePhotos(g.actor, parsed.data.ids, { ip: await getClientIp() })
    refresh(res.tags)
    return { ok: res.done.length > 0, message: bulkMessage(res.done.length, res.skipped.length, "onaylandı") }
  } catch (err) {
    return mapError(err)
  }
}

/** Reddet (tekli ya da toplu). Alanlar: ids (çoklu), reason ("OFF_TOPIC" | "PRIVACY" | "COPYRIGHT" | "LOW_QUALITY" | "OTHER"). */
export async function rejectPhotosAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("content.hide")
  if ("state" in g) return g.state
  const values = { reason: str(formData, "reason") }
  const parsed = rejectPhotosSchema.safeParse({ ids: strs(formData, "ids"), reason: values.reason })
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    const res = await rejectPhotos(g.actor, parsed.data.ids, parsed.data.reason, { ip: await getClientIp() })
    refresh(res.tags)
    return {
      ok: res.done.length > 0,
      message: `${bulkMessage(res.done.length, res.skipped.length, `reddedildi (${PHOTO_REJECT_REASON_LABEL[parsed.data.reason].toLowerCase()})`)}`,
    }
  } catch (err) {
    return mapError(err, values)
  }
}

// ---------------------------------------------------------------------------
// Kullanıcılar
// ---------------------------------------------------------------------------

/** Kullanıcı eylemi ortak giriş: hedefi yükler, `can()` hedef rolüyle denetlenir. */
async function userGate(action: Action, userId: string): Promise<{ actor: AuthzUser } | { state: ActionState }> {
  const base = await getLiveActor()
  if (!base) return { state: { ok: false, message: "Giriş yapmalısın." } }
  if (!can(base, "admin.access")) return { state: { ok: false, message: FORBIDDEN } }
  const t = /^[a-z0-9]{10,40}$/.test(userId) ? await targetUser(userId) : null
  if (!t || t.status === "DELETED") return { state: { ok: false, message: "Üye bulunamadı ya da bu işlem artık uygulanamaz." } }
  if (!can(base, action, { targetUser: { id: t.id, role: t.role } })) return { state: { ok: false, message: FORBIDDEN } }
  return { actor: base }
}

/** Yazarı uyar. Alanlar: userId, message (10–500). Bildirim (MOD_WARNING) + e-posta. */
export async function warnUserAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = { userId: str(formData, "userId"), message: str(formData, "message") }
  const g = await userGate("user.warn", values.userId)
  if ("state" in g) return { ...g.state, values }
  const parsed = warnUserSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    refresh((await warnUser(g.actor, { ...parsed.data, ip: await getClientIp() })).tags)
    return { ok: true, message: "Uyarı gönderildi (bildirim ve e-posta)." }
  } catch (err) {
    return mapError(err, values)
  }
}

/** Askıya al. Alanlar: userId, duration ("1d" | "7d" | "30d" | "forever"), reason (zorunlu, 5–500). */
export async function suspendUserAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = { userId: str(formData, "userId"), duration: str(formData, "duration"), reason: str(formData, "reason") }
  const g = await userGate("user.suspend", values.userId)
  if ("state" in g) return { ...g.state, values }
  const parsed = suspendUserSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    refresh((await suspendUser(g.actor, { ...parsed.data, ip: await getClientIp() })).tags)
    return { ok: true, message: `Üye askıya alındı (${SUSPEND_DURATION_LABEL[parsed.data.duration].toLowerCase()}). Bilgilendirme e-postası gönderildi.` }
  } catch (err) {
    return mapError(err, values)
  }
}

/** Askıyı kaldır. Alan: userId. */
export async function unsuspendUserAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = { userId: str(formData, "userId") }
  const g = await userGate("user.suspend", values.userId)
  if ("state" in g) return { ...g.state, values }
  const parsed = unsuspendUserSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    refresh((await unsuspendUser(g.actor, { ...parsed.data, ip: await getClientIp() })).tags)
    return { ok: true, message: "Askı kaldırıldı." }
  } catch (err) {
    return mapError(err, values)
  }
}

/** Rol değiştir (yalnızca admin; kendi rolünü değiştiremez; son aktif admin düşürülemez). Alanlar: userId, role. */
export async function setUserRoleAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = { userId: str(formData, "userId"), role: str(formData, "role") }
  const g = await userGate("role.assign", values.userId)
  if ("state" in g) return { ...g.state, values }
  const parsed = setRoleSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    const res = await setUserRole(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh(res.tags)
    return { ok: true, message: res.changed ? `Rol “${ROLE_LABEL[parsed.data.role]}” olarak değiştirildi.` : "Üye zaten bu rolde." }
  } catch (err) {
    return mapError(err, values)
  }
}

/** Hesabı sil (yalnızca admin). Alanlar: userId, confirmUsername (kullanıcı adı), contentMode ("anonymize" | "delete"; varsayılan anonymize). */
export async function deleteUserAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = { userId: str(formData, "userId"), confirmUsername: str(formData, "confirmUsername"), contentMode: str(formData, "contentMode") }
  const g = await userGate("user.delete", values.userId)
  if ("state" in g) return { ...g.state, values }
  const parsed = deleteUserSchema.safeParse({ ...values, contentMode: values.contentMode || undefined })
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    const res = await deleteUserAsAdmin(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh(res.tags)
    return { ok: true, message: "Hesap silindi. Kullanıcıya bilgilendirme e-postası gönderildi." }
  } catch (err) {
    return mapError(err, values)
  }
}

// ---------------------------------------------------------------------------
// Dilim 2: kamp alanları, birleştirme, mükerrer, öneriler
// ---------------------------------------------------------------------------

const EDIT_KEYS = [
  "name", "description", "kind", "hasWater", "hasElectricity", "hasShower", "hasToilet", "petsAllowed", "tentsAllowed", "caravansAllowed",
  "nearSea", "forested", "fee", "feeNote", "website", "phone", "openingHours", "capacity", "address", "lat", "lng",
] as const

/**
 * Kamp düzenle (moderatör+). Alanlar: id + düzenlenecek alanların HEPSİ ya da bir kısmı (formda OLMAYAN alan dokunulmaz):
 * name, description, kind, hasWater|hasElectricity|hasShower|hasToilet|petsAllowed|tentsAllowed|caravansAllowed|nearSea|forested
 * ("true" | "false" | ""), fee, feeNote, website, phone, openingHours, capacity, address, lat+lng (birlikte). Değişen her alan
 * otomatik kilitlenir; slug değişmez. Başarı iletisi değişen alan sayısını söyler.
 */
export async function updateCampsiteAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("campsite.edit")
  if ("state" in g) return g.state
  const raw: Record<string, string> = { id: str(formData, "id") }
  for (const k of EDIT_KEYS) if (formData.has(k)) raw[k] = str(formData, k)
  const parsed = campsiteEditSchema.safeParse(raw)
  if (!parsed.success) return invalid(parsed.error, raw)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values: raw }
  try {
    const res = await updateCampsite(g.actor, parsed.data, { ip: await getClientIp() })
    refresh([...res.tags, ...CAMP_SET_TAGS])
    return { ok: true, message: res.changed.length ? `Kaydedildi (${res.changed.length} alan değişti ve kilitlendi).` : "Değişiklik yok." }
  } catch (err) {
    return mapError(err, raw)
  }
}

/** Gizle / yayınla. Alanlar: id, status ("HIDDEN" | "PUBLISHED"). */
export async function setCampsiteStatusAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("campsite.edit")
  if ("state" in g) return g.state
  const values = { id: str(formData, "id"), status: str(formData, "status") }
  const parsed = campsiteStatusSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    const res = await setCampsiteStatus(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh([...res.tags, ...CAMP_SET_TAGS])
    return res.changed ? { ok: true, message: `Kamp ${CAMPSITE_STATUS_LABEL[parsed.data.status].toLowerCase()} yapıldı.` } : { ok: false, message: "Kamp bu duruma uygun değil. Sayfayı yenile." }
  } catch (err) {
    return mapError(err, values)
  }
}

/** "OSM'de kayıp" kamplarını toplu gizle. Alanlar: ids (çoklu, ≤50). */
export async function bulkHideMissingAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("campsite.edit")
  if ("state" in g) return g.state
  const parsed = bulkHideSchema.safeParse({ ids: strs(formData, "ids") })
  if (!parsed.success) return invalid(parsed.error)
  const rl = await limited(g.actor)
  if (rl) return rl
  try {
    const res = await bulkHideMissing(g.actor, parsed.data.ids, { ip: await getClientIp() })
    refresh([...res.tags, ...CAMP_SET_TAGS])
    return { ok: true, message: `${res.done.length} kamp gizlendi${res.skipped.length ? `, ${res.skipped.length} kamp atlandı` : ""}.` }
  } catch (err) {
    return mapError(err)
  }
}

/** Alan kilidini aç (bir sonraki OSM içe aktarmada güncellenir). Alanlar: id, field. */
export async function unlockFieldAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("campsite.edit")
  if ("state" in g) return g.state
  const values = { id: str(formData, "id"), field: str(formData, "field") }
  const parsed = unlockFieldSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    const res = await unlockCampsiteField(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh(res.tags)
    return { ok: true, message: "Kilit açıldı." }
  } catch (err) {
    return mapError(err, values)
  }
}

/** Kapak fotoğrafı. Alanlar: id, photoId (boş = otomatik). */
export async function setCoverAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("campsite.edit")
  if ("state" in g) return g.state
  const values = { id: str(formData, "id"), photoId: str(formData, "photoId") }
  const parsed = coverSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    const res = await setCampsiteCover(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh(res.tags)
    return { ok: true, message: parsed.data.photoId ? "Kapak fotoğrafı değiştirildi." : "Kapak otomatik seçime döndü." }
  } catch (err) {
    return mapError(err, values)
  }
}

/** Birleştir (yalnızca admin). Alanlar: keepId (kalan), dropId (birleşen), fillEmpty ("true" varsayılan | "false"). */
export async function mergeCampsitesAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("campsite.merge")
  if ("state" in g) return g.state
  const values = { keepId: str(formData, "keepId"), dropId: str(formData, "dropId"), fillEmpty: str(formData, "fillEmpty") }
  const parsed = mergeSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    const res = await mergeCampsites(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh([...res.tags, ...CAMP_SET_TAGS])
    const m = res.moved
    return { ok: true, message: `Birleştirildi: ${m.reviews + m.reviewConflicts} yorum, ${m.photos} fotoğraf, ${m.stays} kamp yaptım ve ${m.favorites} favori taşındı. Eski adres yeni kampa yönlenir.` }
  } catch (err) {
    return mapError(err, values)
  }
}

/** "Farklı yerler": mükerrer adayı kalıcı gizle (yalnızca admin). Alanlar: aId, bId. */
export async function dismissDuplicateAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("campsite.merge")
  if ("state" in g) return g.state
  const values = { aId: str(formData, "aId"), bId: str(formData, "bId") }
  const parsed = dismissDuplicateSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    await dismissDuplicate(g.actor, { ...parsed.data, ip: await getClientIp() })
    return { ok: true, message: "Çift farklı yerler olarak işaretlendi; bir daha listelenmeyecek." }
  } catch (err) {
    return mapError(err, values)
  }
}

/** Öneriyi onayla (yayına al). Alanlar: id. Öneren bildirim alır. */
export async function approveSuggestionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("suggestion.review")
  if ("state" in g) return g.state
  const values = { id: str(formData, "id") }
  const parsed = approveSuggestionSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    const res = await approveSuggestion(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh([...res.tags, ...CAMP_SET_TAGS])
    return { ok: true, message: "Öneri onaylandı ve yayına alındı." }
  } catch (err) {
    return mapError(err, values)
  }
}

/** Öneriyi reddet. Alanlar: id, reason (DUPLICATE|NOT_CAMPSITE|WRONG_LOCATION|INSUFFICIENT|OTHER), note (≤500, yalnızca denetim kaydı), duplicateOfId (reason=DUPLICATE iken isteğe bağlı). */
export async function rejectSuggestionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("suggestion.review")
  if ("state" in g) return g.state
  const values = { id: str(formData, "id"), reason: str(formData, "reason"), note: str(formData, "note"), duplicateOfId: str(formData, "duplicateOfId") }
  const parsed = rejectSuggestionSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    const res = await rejectSuggestion(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh(res.tags)
    return { ok: true, message: `Öneri reddedildi (${SUGGESTION_REJECT_REASON_LABEL[parsed.data.reason].toLowerCase()}).` }
  } catch (err) {
    return mapError(err, values)
  }
}

/** Bilgi düzeltmesini onayla. Alanlar: id, fields (çoklu: uygulanacak alan adları). */
export async function approveCampsiteEditAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("suggestion.review")
  if ("state" in g) return g.state
  const parsed = approveEditSchema.safeParse({ id: str(formData, "id"), fields: strs(formData, "fields") })
  if (!parsed.success) return invalid(parsed.error)
  const rl = await limited(g.actor)
  if (rl) return rl
  try {
    const res = await approveCampsiteEdit(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh([...res.tags, ...(res.applied.length ? CAMP_SET_TAGS : [])])
    return { ok: true, message: res.applied.length ? `${res.applied.length} bilgi kamp sayfasına işlendi.` : "Düzeltme incelendi; kamp bilgisi değişmedi." }
  } catch (err) {
    return mapError(err)
  }
}

/** Bilgi düzeltmesini reddet. Alanlar: id, reason (UNVERIFIED|WRONG|OTHER). */
export async function rejectCampsiteEditAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("suggestion.review")
  if ("state" in g) return g.state
  const parsed = rejectEditSchema.safeParse({ id: str(formData, "id"), reason: str(formData, "reason") })
  if (!parsed.success) return invalid(parsed.error)
  const rl = await limited(g.actor)
  if (rl) return rl
  try {
    const res = await rejectCampsiteEdit(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh(res.tags)
    return { ok: true, message: "Düzeltme reddedildi." }
  } catch (err) {
    return mapError(err)
  }
}

/** İşletme başvurusunu onayla (moderatör+). Alanlar: id. Aynı kampın diğer bekleyenleri otomatik reddedilir. */
export async function approveClaimAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("campsite.claim.review")
  if ("state" in g) return g.state
  const parsed = approveClaimSchema.safeParse({ id: str(formData, "id") })
  if (!parsed.success) return invalid(parsed.error)
  const rl = await limited(g.actor)
  if (rl) return rl
  try {
    const res = await approveCampsiteClaim(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh(res.tags)
    return { ok: true, message: "Başvuru onaylandı; üye artık bu kampın işletmecisi." }
  } catch (err) {
    return mapError(err)
  }
}

/** İşletme başvurusunu reddet (moderatör+). Alanlar: id, reason (unverifiable|not_owner|duplicate|other). */
export async function rejectClaimAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("campsite.claim.review")
  if ("state" in g) return g.state
  const parsed = rejectClaimSchema.safeParse({ id: str(formData, "id"), reason: str(formData, "reason") })
  if (!parsed.success) return invalid(parsed.error)
  const rl = await limited(g.actor)
  if (rl) return rl
  try {
    const res = await rejectCampsiteClaim(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh(res.tags)
    return { ok: true, message: "Başvuru reddedildi." }
  } catch (err) {
    return mapError(err)
  }
}

/** İşletme sahipliğini kaldır (yalnızca admin). Alanlar: id (onaylı başvurunun kimliği). */
export async function revokeClaimAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("campsite.claim.revoke")
  if ("state" in g) return g.state
  const parsed = revokeClaimSchema.safeParse({ id: str(formData, "id") })
  if (!parsed.success) return invalid(parsed.error)
  const rl = await limited(g.actor)
  if (rl) return rl
  try {
    const res = await revokeCampsiteClaim(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh(res.tags)
    return { ok: true, message: "Sahiplik kaldırıldı." }
  } catch (err) {
    return mapError(err)
  }
}

// ---------------------------------------------------------------------------
// Site metinleri (dilim 3)
// ---------------------------------------------------------------------------

export type SaveLandingState = ActionState & {
  /** Hata anahtarları: alan anahtarı ("hero.title"), "faq.<i>.q|a", "faq". */
  errors?: LandingErrors
  /** Başka bir yönetici arada kaydetti: sayfa yenilenmeli. */
  conflict?: boolean
  /** Başarıda kaydedilmiş (normalize edilmiş) içerik ve yeni sürüm. */
  content?: LandingInput
  updatedAt?: string | null
}

/**
 * Açılış sayfası metinlerini ve SSS'yi kaydeder. Alan: payload (JSON: { values, faq, baseUpdatedAt }).
 * Yalnızca admin. Yalnızca varsayılandan farklı metinler saklanır; değişiklik yoksa kayıt/denetim yazılmaz.
 */
export async function saveLandingContentAction(_prev: SaveLandingState, formData: FormData): Promise<SaveLandingState> {
  const g = await gate("site.content.edit")
  if ("state" in g) return g.state
  const raw = str(formData, "payload")
  if (!raw || raw.length > LANDING_PAYLOAD_MAX) return { ok: false, message: "Geçersiz istek." }
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return { ok: false, message: "Geçersiz istek." }
  }
  const parsed = landingPayloadSchema.safeParse(json)
  if (!parsed.success) return { ok: false, message: "Geçersiz istek." }
  const rl = await limited(g.actor)
  if (rl) return rl
  try {
    const res = await saveLandingContent(g.actor, {
      content: { values: parsed.data.values, faq: parsed.data.faq },
      baseUpdatedAt: parsed.data.baseUpdatedAt,
      ip: await getClientIp(),
    })
    refresh(res.tags)
    return {
      ok: true,
      message: res.changed ? "Metinler kaydedildi. Ana sayfa güncellendi." : "Değişiklik yoktu; bir şey kaydedilmedi.",
      content: { values: res.values, faq: res.faq },
      updatedAt: res.updatedAt,
    }
  } catch (err) {
    if (err instanceof LandingValidationError) {
      const n = Object.keys(err.errors).length
      return { ok: false, message: `${n} alanda hata var. İşaretli alanları düzelt.`, errors: err.errors }
    }
    if (err instanceof ContentConflictError) {
      return { ok: false, conflict: true, message: "Sen düzenlerken başka bir yönetici metinleri kaydetti. Değişikliklerini kopyalayıp sayfayı yenile." }
    }
    return mapError(err)
  }
}

// ---------------------------------------------------------------------------
// Google eşleştirme (aşama g, yalnızca admin)
// ---------------------------------------------------------------------------

export type GoogleCandidatesResult = { ok: true; candidates: GoogleCandidateRow[] } | { ok: false; message: string }

/** Text Search adayları. Argüman: kamp `id`. Her çağrı günlük Google limitinden düşer. */
export async function searchGoogleCandidatesAction(id: string): Promise<GoogleCandidatesResult> {
  const g = await gate("google.match")
  if ("state" in g) return { ok: false, message: g.state.message ?? FORBIDDEN }
  const parsed = googleMatchSchema.safeParse({ id, placeId: "" })
  if (!parsed.success) return { ok: false, message: "Geçersiz istek." }
  const rl = await limited(g.actor)
  if (rl) return { ok: false, message: rl.message ?? GENERIC_ERROR }
  try {
    return { ok: true, candidates: await findGoogleCandidates(g.actor, parsed.data.id) }
  } catch (err) {
    if (err instanceof GoogleDisabledError) return { ok: false, message: "Google kutusu kapalı. GOOGLE_PLACES_ENABLED ve API anahtarını ayarla." }
    if (err instanceof GoogleLimitError) return { ok: false, message: "Günlük Google çağrı limiti doldu." }
    if (err instanceof CampsiteUnavailableError) return { ok: false, message: "Kamp bulunamadı ya da konumu yok." }
    console.error("[admin google candidates]", err instanceof Error ? err.message : err)
    return { ok: false, message: "Google şu an yanıt vermiyor. Biraz sonra tekrar dene." }
  }
}

/** Eşleştir ya da kaldır. Alanlar: id, placeId (boş = eşleşmeyi kaldır). */
export async function setGooglePlaceAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const g = await gate("google.match")
  if ("state" in g) return g.state
  const values = { id: str(formData, "id"), placeId: str(formData, "placeId") }
  const parsed = googleMatchSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const rl = await limited(g.actor)
  if (rl) return { ...rl, values }
  try {
    const res = await setGooglePlaceId(g.actor, { ...parsed.data, ip: await getClientIp() })
    refresh(res.tags)
    return { ok: true, message: parsed.data.placeId ? "Google yeri eşleştirildi." : "Google eşleşmesi kaldırıldı." }
  } catch (err) {
    if (err instanceof GooglePlaceAlreadyLinkedError) return { ok: false, message: err.message, values }
    return mapError(err, values)
  }
}
