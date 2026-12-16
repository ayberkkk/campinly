import "server-only"

import { assertCan, ForbiddenError, type AuthzUser } from "@/lib/authz"
import { prisma } from "@/lib/db"
import type { Prisma } from "@/lib/generated/prisma/client"
import { getEnv } from "@/lib/env"
import { hashPassword, verifyPassword } from "@/lib/auth/password"
import { forgetProfileGate } from "@/lib/profile-gate"
import { accountDeletedMail, passwordChangedMail, sendMailSafe, setPasswordMail } from "@/lib/mail"
import { runInBackground } from "@/lib/mail/background"
import { enforceRateLimit } from "@/lib/rate-limit"
import { campsiteTag } from "@/lib/services/campsites"
import { createResetToken } from "@/lib/services/email-tokens"
import { recomputeTopic, forumTags } from "@/lib/services/forum"
import { userTag } from "@/lib/services/profile"
import { recomputeCampsiteStats } from "@/lib/services/reviews"
import { deleteObject } from "@/lib/storage/s3"
import { publicUrl } from "@/lib/storage/url"
import { avatarUrl } from "@/lib/ui/avatar"
import type { ContentMode } from "@/lib/validation/account"

/**
 * Hesap güvenliği ve KVKK (aşama e, dilim 2): şifre değiştirme/belirleme, veri indirme, hesap silme.
 * Yetki (oturum, account.manage) ve cache etiketlerinin `updateTag`'i action/route katmanında; burada veri ve tutarlılık.
 */

function siteUrl(path: string): string {
  return `${getEnv().NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "")}${path}`
}

// ---------------------------------------------------------------------------
// Şifre
// ---------------------------------------------------------------------------

export type ChangePasswordResult =
  | { ok: true; email: string }
  | { ok: false; reason: "rate" | "wrong_current" | "no_password" | "unavailable"; message: string }

export const WRONG_CURRENT_MESSAGE = "Mevcut şifre hatalı."

/**
 * Şifresi olan üye için. Hız sınırı (account:password, 5/saat) her denemeyi sayar. Başarıda: yeni argon2 özeti,
 * `sessionsValidAfter = şimdi` (TÜM mevcut JWT oturumları düşer; action çağıran cihazın oturumunu yeniden açar),
 * bekleyen şifre-sıfırlama jetonları silinir, bilgilendirme e-postası arka planda gider.
 */
export async function changePassword(args: { userId: string; currentPassword: string; newPassword: string }): Promise<ChangePasswordResult> {
  const rl = await enforceRateLimit("account:password", args.userId)
  if (!rl.ok) return { ok: false, reason: "rate", message: rl.message }

  const user = await prisma.user.findUnique({ where: { id: args.userId }, select: { id: true, email: true, username: true, passwordHash: true, status: true } })
  if (!user || user.status === "DELETED") return { ok: false, reason: "unavailable", message: "Hesap bulunamadı." }
  if (!user.passwordHash) {
    return { ok: false, reason: "no_password", message: "Hesabında henüz şifre yok. “Şifre belirle” ile e-postana bir bağlantı gönderebiliriz." }
  }
  if (!(await verifyPassword(user.passwordHash, args.currentPassword))) return { ok: false, reason: "wrong_current", message: WRONG_CURRENT_MESSAGE }

  const passwordHash = await hashPassword(args.newPassword)
  const now = new Date()
  // Eşzamanlı değişiklikte (özet artık farklı) ikincisi sessizce ezmesin.
  const res = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({ where: { id: user.id, passwordHash: user.passwordHash }, data: { passwordHash, sessionsValidAfter: now } })
    if (updated.count === 0) return false
    await tx.emailToken.deleteMany({ where: { userId: user.id, type: "RESET_PASSWORD" } })
    return true
  })
  if (!res) return { ok: false, reason: "wrong_current", message: WRONG_CURRENT_MESSAGE }

  runInBackground("password-changed-mail", () =>
    sendMailSafe(user.email, passwordChangedMail({ username: user.username, resetUrl: siteUrl("/sifremi-unuttum") }), "password-changed"),
  )
  return { ok: true, email: user.email }
}

export type SetPasswordRequestResult =
  | { ok: true; message: string }
  | { ok: false; reason: "rate" | "has_password" | "unverified" | "unavailable"; message: string }

/**
 * Şifresiz (yalnızca Google) üye: "Şifre belirle" = e-posta sahipliğini kanıtlayan bağlantı gönderilir; üye mevcut
 * şifre-sıfırlama sayfasında (`/sifre-sifirla?token=`) şifresini belirler. Gerekçe: oturumun ne kadar yeni olduğunu
 * taşımak gerekmez ve çalıntı bir oturum şifre belirleyip hesabı ele geçiremez.
 */
export async function requestSetPassword(userId: string): Promise<SetPasswordRequestResult> {
  const rl = await enforceRateLimit("account:password", userId)
  if (!rl.ok) return { ok: false, reason: "rate", message: rl.message }
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, username: true, passwordHash: true, emailVerified: true, status: true } })
  if (!user || user.status === "DELETED") return { ok: false, reason: "unavailable", message: "Hesap bulunamadı." }
  if (user.passwordHash) return { ok: false, reason: "has_password", message: "Hesabında zaten bir şifre var. Değiştirmek için mevcut şifreni gir." }
  if (!user.emailVerified) return { ok: false, reason: "unverified", message: "Önce e-posta adresini doğrulamalısın." }
  const token = await createResetToken(user.id)
  const url = siteUrl(`/sifre-sifirla?token=${encodeURIComponent(token)}`)
  runInBackground("set-password-mail", () => sendMailSafe(user.email, setPasswordMail({ username: user.username, url }), "set-password"))
  return { ok: true, message: "Şifre belirleme bağlantısını e-posta adresine gönderdik. Bağlantı 1 saat geçerlidir." }
}

// ---------------------------------------------------------------------------
// Veri indirme
// ---------------------------------------------------------------------------

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null)
const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null)

/** Bildirim yükünden yalnızca içerik bağlantı kimlikleri; başka üyelerin kimliği (fromUserId) dışarı verilmez. */
const NOTIFICATION_PAYLOAD_KEYS = ["topicId", "postId", "reviewId", "replyId", "slug"] as const
function safePayload(payload: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    for (const k of NOTIFICATION_PAYLOAD_KEYS) {
      const v = (payload as Record<string, unknown>)[k]
      if (typeof v === "string") out[k] = v
    }
  }
  return out
}

/**
 * KVKK veri taşıma/erişim: kullanıcının KENDİ verisi. YOK: şifre özeti, oturum, Account jetonları, e-posta jetonları,
 * başka üyelerin kişisel verisi (e-posta, kullanıcı adı, bildirimlerdeki fromUserId, yorumlara başkalarının yanıtları).
 */
export async function exportUserData(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true, email: true, emailVerified: true, username: true, displayName: true, image: true, avatarKey: true, bio: true,
      equipment: true, role: true, status: true, approvedPostCount: true, createdAt: true,
      notifyEmailTopicReply: true, notifyEmailReviewReply: true, notifyInAppTopicReply: true, notifyInAppReviewReply: true,
      accounts: { select: { provider: true } },
    },
  })
  if (!user) return null
  // Şifre özeti hiç okunmaz: yalnızca "var mı" bilgisi.
  const hasPassword = (await prisma.user.count({ where: { id: userId, passwordHash: { not: null } } })) > 0

  const [consents, reviews, replies, topics, posts, subscriptions, favorites, stays, photos, notifications, badges, reports, helpfulVotes, postLikes, suggested, campsiteEdits, campsiteClaims] = await Promise.all([
    prisma.consentRecord.findMany({ where: { userId }, orderBy: { grantedAt: "asc" }, select: { type: true, version: true, grantedAt: true, revokedAt: true, ip: true } }),
    prisma.review.findMany({
      where: { authorId: userId },
      orderBy: { createdAt: "asc" },
      include: { campsite: { select: { slug: true, name: true } }, revisions: { orderBy: { createdAt: "asc" } } },
    }),
    prisma.reviewReply.findMany({ where: { authorId: userId }, orderBy: { createdAt: "asc" }, select: { id: true, reviewId: true, body: true, status: true, createdAt: true, review: { select: { campsite: { select: { slug: true, name: true } } } } } }),
    prisma.forumTopic.findMany({ where: { authorId: userId }, orderBy: { createdAt: "asc" }, select: { id: true, title: true, slug: true, status: true, createdAt: true, category: { select: { slug: true, name: true } }, campsite: { select: { slug: true, name: true } } } }),
    prisma.forumPost.findMany({
      where: { authorId: userId },
      orderBy: { createdAt: "asc" },
      select: { id: true, body: true, isFirstPost: true, quotedPostId: true, likeCount: true, status: true, editedAt: true, createdAt: true, topic: { select: { id: true, title: true, slug: true, category: { select: { slug: true } } } } },
    }),
    prisma.topicSubscription.findMany({ where: { userId }, select: { createdAt: true, topic: { select: { id: true, title: true, slug: true, category: { select: { slug: true } } } } } }),
    prisma.favorite.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, select: { list: true, createdAt: true, campsite: { select: { slug: true, name: true } } } }),
    prisma.campsiteStay.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, select: { stayedOn: true, createdAt: true, campsite: { select: { slug: true, name: true } } } }),
    prisma.photo.findMany({ where: { uploaderId: userId }, orderBy: { createdAt: "asc" }, select: { id: true, storageKey: true, width: true, height: true, caption: true, status: true, createdAt: true, forumPostId: true, campsite: { select: { slug: true, name: true } } } }),
    prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, select: { type: true, payload: true, readAt: true, emailedAt: true, createdAt: true } }),
    prisma.userBadge.findMany({ where: { userId }, orderBy: { awardedAt: "asc" }, select: { awardedAt: true, badge: { select: { code: true, name: true } } } }),
    prisma.report.findMany({ where: { reporterId: userId }, orderBy: { createdAt: "asc" }, select: { targetType: true, targetId: true, reason: true, note: true, status: true, createdAt: true } }),
    prisma.reviewHelpfulVote.findMany({ where: { userId }, select: { createdAt: true, review: { select: { id: true, campsite: { select: { slug: true, name: true } } } } } }),
    prisma.forumPostLike.findMany({ where: { userId }, select: { createdAt: true, postId: true } }),
    prisma.campsite.findMany({ where: { submittedById: userId }, select: { slug: true, name: true, status: true, createdAt: true } }),
    prisma.campsiteEdit.findMany({ where: { submittedById: userId }, orderBy: { createdAt: "asc" }, select: { changes: true, note: true, status: true, createdAt: true, campsite: { select: { slug: true, name: true } } } }),
    prisma.campsiteClaim.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, select: { contactName: true, role: true, phone: true, note: true, status: true, rejectionReason: true, createdAt: true, reviewedAt: true, campsite: { select: { slug: true, name: true } } } }),
  ])

  const postUrl = (t: { slug: string; category: { slug: string } }) => `/forum/${t.category.slug}/${t.slug}`
  return {
    meta: {
      format: "campinly-veri-aktarimi",
      version: 1,
      generatedAt: new Date().toISOString(),
      note: "Bu dosya yalnızca senin kişisel verilerini ve katkılarını içerir. Şifre, oturum ve jeton bilgileri ile başka üyelerin kişisel verileri dahil değildir.",
    },
    profile: {
      id: user.id,
      email: user.email,
      emailVerified: iso(user.emailVerified),
      username: user.username,
      displayName: user.displayName,
      bio: user.bio,
      equipment: user.equipment,
      role: user.role,
      status: user.status,
      joinedAt: user.createdAt.toISOString(),
      avatarUrl: avatarUrl(user),
      hasPassword,
      linkedSignInProviders: user.accounts.map((a) => a.provider),
    },
    notificationPreferences: {
      forumReplyInApp: user.notifyInAppTopicReply,
      forumReplyEmail: user.notifyEmailTopicReply,
      reviewReplyInApp: user.notifyInAppReviewReply,
      reviewReplyEmail: user.notifyEmailReviewReply,
    },
    consents: consents.map((c) => ({ type: c.type, version: c.version, grantedAt: c.grantedAt.toISOString(), revokedAt: iso(c.revokedAt), ip: c.ip })),
    reviews: reviews.map((r) => ({
      id: r.id,
      campsite: r.campsite,
      overall: r.overall,
      cleanliness: r.cleanliness,
      quiet: r.quiet,
      safety: r.safety,
      scenery: r.scenery,
      access: r.access,
      body: r.body,
      visitedOn: day(r.visitedOn),
      stayType: r.stayType,
      status: r.status,
      helpfulCount: r.helpfulCount,
      createdAt: r.createdAt.toISOString(),
      editedAt: iso(r.editedAt),
      previousVersions: r.revisions.map((v) => ({ overall: v.overall, body: v.body, visitedOn: day(v.visitedOn), stayType: v.stayType, savedAt: v.createdAt.toISOString() })),
    })),
    reviewReplies: replies.map((r) => ({ id: r.id, reviewId: r.reviewId, campsite: r.review.campsite, body: r.body, status: r.status, createdAt: r.createdAt.toISOString() })),
    forumTopics: topics.map((t) => ({ id: t.id, title: t.title, path: postUrl(t), category: t.category.name, campsite: t.campsite, status: t.status, createdAt: t.createdAt.toISOString() })),
    forumPosts: posts.map((p) => ({
      id: p.id,
      topic: { id: p.topic.id, title: p.topic.title, path: postUrl(p.topic) },
      body: p.body,
      isFirstPost: p.isFirstPost,
      quotedPostId: p.quotedPostId,
      likeCount: p.likeCount,
      status: p.status,
      createdAt: p.createdAt.toISOString(),
      editedAt: iso(p.editedAt),
    })),
    followedTopics: subscriptions.map((s) => ({ topicId: s.topic.id, title: s.topic.title, path: postUrl(s.topic), since: s.createdAt.toISOString() })),
    favorites: favorites.map((f) => ({ campsite: f.campsite, list: f.list, addedAt: f.createdAt.toISOString() })),
    stays: stays.map((s) => ({ campsite: s.campsite, stayedOn: day(s.stayedOn), markedAt: s.createdAt.toISOString() })),
    photos: photos.map((p) => ({ id: p.id, url: publicUrl(p.storageKey), width: p.width, height: p.height, caption: p.caption, status: p.status, campsite: p.campsite, forumPostId: p.forumPostId, uploadedAt: p.createdAt.toISOString() })),
    notifications: notifications.map((n) => ({ type: n.type, createdAt: n.createdAt.toISOString(), readAt: iso(n.readAt), emailedAt: iso(n.emailedAt), references: safePayload(n.payload) })),
    badges: badges.map((b) => ({ code: b.badge.code, name: b.badge.name, awardedAt: b.awardedAt.toISOString() })),
    helpfulVotesGiven: helpfulVotes.map((v) => ({ reviewId: v.review.id, campsite: v.review.campsite, at: v.createdAt.toISOString() })),
    forumLikesGiven: postLikes.map((l) => ({ postId: l.postId, at: l.createdAt.toISOString() })),
    reportsMade: reports.map((r) => ({ targetType: r.targetType, targetId: r.targetId, reason: r.reason, note: r.note, status: r.status, createdAt: r.createdAt.toISOString() })),
    suggestedCampsites: suggested.map((c) => ({ slug: c.slug, name: c.name, status: c.status, createdAt: c.createdAt.toISOString() })),
    campsiteEdits: campsiteEdits.map((e) => ({ campsite: e.campsite, changes: e.changes, note: e.note, status: e.status, createdAt: e.createdAt.toISOString() })),
    /** İşletme başvuruları (telefon dahil; yalnızca sahibine). */
    campsiteClaims: campsiteClaims.map((c) => ({ campsite: c.campsite, contactName: c.contactName, role: c.role, phone: c.phone, note: c.note, status: c.status, rejectionReason: c.rejectionReason, createdAt: c.createdAt.toISOString(), reviewedAt: iso(c.reviewedAt) })),
  }
}

export type UserDataExport = NonNullable<Awaited<ReturnType<typeof exportUserData>>>

export function exportFilename(now = new Date()): string {
  return `campinly-verilerim-${now.toISOString().slice(0, 10)}.json`
}

// ---------------------------------------------------------------------------
// Hesap silme
// ---------------------------------------------------------------------------

export class AccountUnavailableError extends Error {}
/** Tek aktif yönetici kendini silemez / düşürülemez (yönetimsiz kalınmasın). */
export class LastAdminError extends Error {}

/**
 * Tüm AKTİF yöneticileri id sırasıyla kilitler. KİLİT SIRASI (tüm yazarlar için tek kural): önce yöneticiler (bu
 * fonksiyon), sonra hedef kullanıcı satırı. Böylece eşzamanlı rol değişimi/silme/askı birbirini kilitlemez (deadlock yok).
 */
export async function lockActiveAdmins(tx: Prisma.TransactionClient): Promise<string[]> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "User" WHERE "role" = 'ADMIN' AND "status" = 'ACTIVE' ORDER BY "id" FOR UPDATE`
  return rows.map((r) => r.id)
}

/** `targetId` dışında aktif bir yönetici yoksa `LastAdminError`. Çağıran `lockActiveAdmins` ile kilitlemiş olmalı. */
export function assertAnotherAdmin(adminIds: string[], targetId: string): void {
  if (!adminIds.some((id) => id !== targetId)) throw new LastAdminError()
}

export type DeleteAccountResult = {
  /** Silinmeden önceki kullanıcı adı (profil önbelleği/geçidi temizliği için). */
  username: string
  contentMode: ContentMode
  counts: { reviews: number; replies: number; posts: number; topics: number; photos: number }
  /** Çağıranın (server action) `updateTag` ile geçersiz kılacağı önbellek etiketleri. */
  tags: string[]
}

const REMOVED_BODY = "*Bu ileti kaldırıldı.*"

/**
 * Hesabı siler (KVKK). TEK işlemde: kişisel veri temizliği, seçime göre içerik anonimleştirme ya da silme, sayaç/puan
 * yeniden hesapları, AuditLog `user.self_delete` (e-posta yazılmaz). Depo silmeleri (avatar + fotoğraflar) commit
 * SONRASI yapılır; hata loglanır, silme geri alınmaz. Oturum kapatma ve yönlendirme action'dadır.
 *
 * İçerik "anonymize": yorum/ileti kalır, yazar "Silinmiş üye" (status=DELETED satırından). "delete": yorumlar
 * (puan ortalamaları yeniden), yanıtlar ve iletiler DELETED; konunun açılış iletisi silinince, başka yayındaki ileti
 * yoksa konu DELETED, varsa konu kalır ve açılış iletisinin gövdesi "Bu ileti kaldırıldı" olur.
 *
 * Yarış: içerik üreticileri kullanıcı satırını kilitlemez (FK yalnızca KEY SHARE alır, güncelleme çakışmaz); bu yüzden
 * temizlik adımı kullanıcı satırı güncellenmeden hemen önce BİR KEZ DAHA çalıştırılır (süpürme, idempotent). Kalan pencere
 * milisaniyeler; ayrıca oturumlar aynı işlemde geçersiz kılınır.
 */
export async function deleteAccount(args: {
  userId: string
  contentMode: ContentMode
  /** Yönetici silmesi: AuditLog `user.delete` aktör (yönetici) ve ip ile yazılır; verilmezse `user.self_delete`. */
  admin?: { actor: AuthzUser; ip?: string | null }
}): Promise<DeleteAccountResult> {
  const { userId, contentMode } = args
  const now = new Date()
  const storageKeys = new Set<string>()
  const campIds = new Set<string>()
  const topicIds = new Set<string>()
  const counts = { reviews: 0, replies: 0, posts: 0, topics: 0, photos: 0 }

  const out = await prisma.$transaction(
    async (tx) => {
      // Kilit sırası: önce (hedef yöneticiyse) tüm aktif yöneticiler, sonra hedef satır (bkz. lockActiveAdmins).
      const peek = await tx.user.findUnique({ where: { id: userId }, select: { role: true } })
      let admins: string[] | null = null
      if (peek?.role === "ADMIN") admins = await lockActiveAdmins(tx)
      // Çift gönderim / eşzamanlı silme: kullanıcı satırını kilitle.
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`
      const u = await tx.user.findUnique({ where: { id: userId }, select: { id: true, email: true, username: true, avatarKey: true, role: true, status: true } })
      if (!u || u.status === "DELETED") throw new AccountUnavailableError()
      if (u.role === "ADMIN") {
        admins ??= await lockActiveAdmins(tx) // rol bu arada yükseltildiyse (nadir)
        if (u.status === "ACTIVE") assertAnotherAdmin(admins, u.id)
      }
      if (args.admin) {
        // Yönetici silmesi: aktör kilitler altında canlı DB durumuyla yeniden doğrulanır.
        const a = await tx.user.findUnique({ where: { id: args.admin.actor.id }, select: { role: true, status: true, suspendedUntil: true, emailVerified: true } })
        if (!a) throw new ForbiddenError("user.delete")
        assertCan({ ...args.admin.actor, role: a.role, status: a.status, suspendedUntil: a.suspendedUntil, emailVerified: !!a.emailVerified }, "user.delete", { targetUser: { id: u.id, role: u.role } })
      }
      if (u.avatarKey) storageKeys.add(u.avatarKey)

      /** İdempotent veri temizliği (iki kez çalışır; ikincisi yarışta eklenenleri süpürür). */
      const purge = async () => {
        // --- Fotoğraflar: her iki seçenekte depodan + DB'den silinir; kapak ve sayaç tutarlı. ---
        const photos = await tx.photo.findMany({ where: { uploaderId: userId }, select: { id: true, campsiteId: true, storageKey: true, variants: true } })
        if (photos.length) {
          for (const p of photos) {
            storageKeys.add(p.storageKey)
            for (const k of Object.values((p.variants ?? {}) as Record<string, unknown>)) if (typeof k === "string") storageKeys.add(k)
            if (p.campsiteId) campIds.add(p.campsiteId)
          }
          counts.photos += photos.length
          const ids = photos.map((p) => p.id)
          await tx.campsite.updateMany({ where: { coverPhotoId: { in: ids } }, data: { coverPhotoId: null } })
          await tx.photo.deleteMany({ where: { id: { in: ids } } })
          const photoCamps = [...new Set(photos.map((p) => p.campsiteId).filter((v): v is string => !!v))]
          if (photoCamps.length) {
            await tx.$executeRaw`UPDATE "Campsite" c SET "photoCount" = (SELECT count(*)::int FROM "Photo" p WHERE p."campsiteId" = c."id" AND p."status" = 'PUBLISHED') WHERE c."id" = ANY(${photoCamps}::text[])`
          }
        }

        // --- "Burada kamp yaptım", favoriler, takipler, bildirimler, rozetler ---
        const stays = await tx.campsiteStay.findMany({ where: { userId }, select: { campsiteId: true } })
        if (stays.length) {
          await tx.campsiteStay.deleteMany({ where: { userId } })
          const ids = stays.map((s) => s.campsiteId)
          for (const id of ids) campIds.add(id)
          await tx.$executeRaw`UPDATE "Campsite" c SET "stayCount" = (SELECT count(*)::int FROM "CampsiteStay" s WHERE s."campsiteId" = c."id") WHERE c."id" = ANY(${ids}::text[])`
        }
        await tx.favorite.deleteMany({ where: { userId } })
        await tx.topicSubscription.deleteMany({ where: { userId } })
        await tx.notification.deleteMany({ where: { userId } })
        await tx.userBadge.deleteMany({ where: { userId } })
        // Bilgi düzeltmeleri: onaylanan bilgi kampta kalır, gönderim kaydı (ve notu) silinir.
        await tx.campsiteEdit.deleteMany({ where: { submittedById: userId } })
        // İşletme başvuruları (telefon, ad, not) silinir; sahip olunan kamplar sahipsiz kalır (olay AuditLog'da).
        await tx.campsiteClaim.deleteMany({ where: { userId } })
        for (const c of await tx.campsite.findMany({ where: { ownerId: userId }, select: { id: true } })) campIds.add(c.id)
        await tx.campsite.updateMany({ where: { ownerId: userId }, data: { ownerId: null } })

        // --- Beğeniler: sayaçlar yeniden hesaplanır ---
        const likes = await tx.forumPostLike.findMany({ where: { userId }, select: { postId: true } })
        if (likes.length) {
          await tx.forumPostLike.deleteMany({ where: { userId } })
          const ids = likes.map((l) => l.postId)
          await tx.$executeRaw`UPDATE "ForumPost" p SET "likeCount" = (SELECT count(*)::int FROM "ForumPostLike" l WHERE l."postId" = p."id") WHERE p."id" = ANY(${ids}::text[])`
          for (const t of await tx.forumPost.findMany({ where: { id: { in: ids } }, select: { topicId: true } })) topicIds.add(t.topicId)
        }
        const votes = await tx.reviewHelpfulVote.findMany({ where: { userId }, select: { reviewId: true } })
        if (votes.length) {
          await tx.reviewHelpfulVote.deleteMany({ where: { userId } })
          const ids = votes.map((v) => v.reviewId)
          await tx.$executeRaw`UPDATE "Review" r SET "helpfulCount" = (SELECT count(*)::int FROM "ReviewHelpfulVote" v WHERE v."reviewId" = r."id") WHERE r."id" = ANY(${ids}::text[])`
          for (const r of await tx.review.findMany({ where: { id: { in: ids } }, select: { campsiteId: true } })) campIds.add(r.campsiteId)
        }

        if (contentMode !== "delete") return

        // --- İçeriği sil: yorumlar ---
        const reviews = await tx.review.findMany({ where: { authorId: userId, status: { not: "DELETED" } }, select: { id: true, campsiteId: true, status: true } })
        if (reviews.length) {
          counts.reviews += reviews.length
          await tx.review.updateMany({ where: { id: { in: reviews.map((r) => r.id) } }, data: { status: "DELETED" } })
          const affected = [...new Set(reviews.filter((r) => r.status === "PUBLISHED").map((r) => r.campsiteId))].sort()
          if (affected.length) {
            // Eşzamanlı yorum yazımlarıyla yarışmamak için kamp satırlarını (sıralı) kilitleyip yeniden hesapla.
            await tx.$queryRaw`SELECT "id" FROM "Campsite" WHERE "id" = ANY(${affected}::text[]) ORDER BY "id" FOR UPDATE`
            for (const id of affected) await recomputeCampsiteStats(tx, id)
          }
        }
        counts.replies += (await tx.reviewReply.updateMany({ where: { authorId: userId, status: { not: "DELETED" } }, data: { status: "DELETED" } })).count

        // --- İçeriği sil: forum iletileri ---
        const posts = await tx.forumPost.findMany({ where: { authorId: userId, status: { not: "DELETED" } }, select: { id: true, topicId: true, isFirstPost: true, status: true } })
        if (posts.length) {
          const touched = [...new Set(posts.map((p) => p.topicId))].sort()
          await tx.$queryRaw`SELECT "id" FROM "ForumTopic" WHERE "id" = ANY(${touched}::text[]) ORDER BY "id" FOR UPDATE`
          // Konu başına "başkalarının yayındaki ileti sayısı" tek sorguda
          const otherRows = await tx.forumPost.groupBy({ by: ["topicId"], where: { topicId: { in: touched }, status: "PUBLISHED", authorId: { not: userId } }, _count: { _all: true } })
          const others = new Map(otherRows.map((r) => [r.topicId, r._count._all]))
          const toDelete: string[] = []
          const toPlaceholder: string[] = []
          const deadTopics: string[] = []
          for (const p of posts) {
            if (p.isFirstPost && p.status === "PUBLISHED" && (others.get(p.topicId) ?? 0) > 0) toPlaceholder.push(p.id)
            else toDelete.push(p.id)
            if (p.isFirstPost && !(others.get(p.topicId) ?? 0)) deadTopics.push(p.topicId)
          }
          // Başkalarının yanıtı olan açılış iletisi: konu kalır, ileti "kaldırıldı" görünür (yazar zaten "Silinmiş üye").
          if (toPlaceholder.length) await tx.forumPost.updateMany({ where: { id: { in: toPlaceholder } }, data: { body: REMOVED_BODY, editedAt: null } })
          if (toDelete.length) await tx.forumPost.updateMany({ where: { id: { in: toDelete } }, data: { status: "DELETED" } })
          if (deadTopics.length) await tx.forumTopic.updateMany({ where: { id: { in: deadTopics } }, data: { status: "DELETED" } })
          counts.posts += toDelete.length
          counts.topics += deadTopics.length
          for (const t of touched) await recomputeTopic(tx, t) // yalnızca etkilenen konular
        }
      }

      await purge()

      // --- Önbellek etiketleri için etkilenen kamp/konular (anonimleştirmede de yazar adı değişir) ---
      const [revs, posts, ownTopics] = await Promise.all([
        tx.review.findMany({ where: { authorId: userId }, select: { campsiteId: true } }),
        tx.forumPost.findMany({ where: { authorId: userId }, select: { topicId: true } }),
        tx.forumTopic.findMany({ where: { authorId: userId }, select: { id: true } }),
      ])
      for (const r of revs) campIds.add(r.campsiteId)
      for (const p of posts) topicIds.add(p.topicId)
      for (const t of ownTopics) topicIds.add(t.id)

      // Süpürme: ilk temizlikten sonra eşzamanlı eklenenler (kullanıcı güncellenmeden hemen önce)
      await purge()

      const tags = new Set<string>([userTag(userId), `user:name:${u.username.toLowerCase()}`, forumTags.index])
      const [camps, topics] = await Promise.all([
        campIds.size ? tx.campsite.findMany({ where: { id: { in: [...campIds] } }, select: { slug: true } }) : [],
        topicIds.size ? tx.forumTopic.findMany({ where: { id: { in: [...topicIds] } }, select: { id: true, category: { select: { slug: true } } } }) : [],
      ])
      for (const c of camps) tags.add(campsiteTag(c.slug))
      for (const t of topics) {
        tags.add(forumTags.topic(t.id))
        tags.add(forumTags.category(t.category.slug))
      }

      // --- Kişisel veri temizliği ---
      await tx.account.deleteMany({ where: { userId } })
      await tx.session.deleteMany({ where: { userId } })
      await tx.emailToken.deleteMany({ where: { userId } })
      await tx.verificationToken.deleteMany({ where: { identifier: { equals: u.email, mode: "insensitive" } } })
      await tx.consentRecord.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } })
      await tx.user.update({
        where: { id: userId },
        data: {
          status: "DELETED",
          role: "MEMBER",
          deletedAt: now,
          email: `deleted+${userId}@campinly.invalid`,
          emailVerified: null,
          passwordHash: null,
          username: `silinmis-${userId.slice(-8).toLowerCase()}`,
          displayName: "Silinmiş üye",
          bio: "",
          equipment: [],
          image: null,
          avatarKey: null,
          suspendedUntil: null,
          sessionsValidAfter: now,
        },
      })

      await tx.auditLog.create({
        data: args.admin
          ? { actorId: args.admin.actor.id, action: "user.delete", targetType: "USER", targetId: userId, metadata: { contentMode, counts }, ip: args.admin.ip ?? null }
          : { actorId: userId, action: "user.self_delete", targetType: "USER", targetId: userId, metadata: { contentMode, counts } },
      })
      return { username: u.username, email: u.email, tags: [...tags] }
    },
    { timeout: 120_000, maxWait: 10_000 },
  )

  // --- Commit sonrası: profil geçidi, depo, e-posta ---
  forgetProfileGate(out.username)
  const results = await Promise.allSettled([...storageKeys].map((k) => deleteObject(k)))
  const failed = results.filter((r) => r.status === "rejected").length
  if (failed) console.error(`[account] ${failed}/${results.length} depo nesnesi silinemedi (kullanıcı ${userId})`)

  runInBackground("account-deleted-mail", () =>
    sendMailSafe(out.email, accountDeletedMail({ username: out.username, contentDeleted: contentMode === "delete" }), "account-deleted"),
  )
  return { username: out.username, contentMode, counts, tags: out.tags }
}
