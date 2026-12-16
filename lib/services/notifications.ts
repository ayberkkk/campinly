import "server-only"
import { prisma } from "@/lib/db"
import { getEnv } from "@/lib/env"
import { Prisma } from "@/lib/generated/prisma/client"
import { notificationMail, sendMailSafe } from "@/lib/mail"
import { runInBackground } from "@/lib/mail/background"
import { CLAIM_REJECT_REASON_LABEL, EDIT_REJECT_REASON_LABEL, PHOTO_REJECT_REASON_LABEL, SUGGESTION_REJECT_REASON_LABEL, type EditRejectReason, type PhotoRejectReason, type SuggestionRejectReason } from "@/lib/admin-labels"

/**
 * Bildirimler (aşama e). Kayıt yazımı (`notifyUsers`) forum/yorum servislerinden, işlem tamamlandıktan sonra çağrılır:
 * site içi tercihe göre kayıt yazar; e-posta (tercih + doğrulanmış + ACTIVE + kısma) yanıttan sonra arka planda gider.
 * Listeleme/okuma servisleri kişiye özeldir: ÖNBELLEĞE ALINMAZ.
 */

export const NOTIFICATIONS_PAGE_SIZE = 20
/** Üyeye görünen bildirim türleri (liste, zil, okunmamış sayısı). SUGGESTION_* aşama f dilim 2'de eklenir. */
export const NOTIFICATION_KINDS = ["TOPIC_REPLY", "QUOTE", "REVIEW_REPLY", "MOD_WARNING", "PHOTO_REJECTED", "SUGGESTION_APPROVED", "SUGGESTION_REJECTED", "CAMPSITE_EDIT_APPROVED", "CAMPSITE_EDIT_REJECTED", "CLAIM_APPROVED", "CLAIM_REJECTED"] as const
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number]
/** `notifyUsers` ile (tercih/kısma kurallarıyla) gönderilen yanıt türleri; moderasyon bildirimleri doğrudan yazılır. */
export type ReplyNotificationKind = "TOPIC_REPLY" | "QUOTE" | "REVIEW_REPLY"

/** Notification.payload şemaları (yönetim servisleri yazar; yalnızca bu alanlar). */
export type ModWarningPayload = { message: string }
/** `reason`: PhotoRejectReason kodu (lib/admin-labels.ts). Kamp fotoğrafı ya da forum iletisi fotoğrafı. */
export type PhotoRejectedPayload = { reason: string } & ({ campsiteSlug: string; campsiteName: string } | { topicPath: string; topicTitle: string })

const FORUM_PAGE_SIZE = 20 // lib/services/forum.ts FORUM_PAGE_SIZE ile aynı (döngüsel içe aktarmadan kaçınmak için)

export type SuggestionApprovedPayload = { campsiteSlug: string; campsiteName: string }
export type SuggestionRejectedPayload = { campsiteName: string; reason: string; duplicateSlug?: string }

/** Bilgi düzeltmesi sonucu. `reason`: EditRejectReason (yalnızca red). */
export type CampsiteEditPayload = { campsiteSlug: string; campsiteName: string; reason?: string }
/** İşletme başvurusu sonucu. `reason`: ClaimRejectReason ya da "other_approved" (yalnızca red). */
export type CampsiteClaimPayload = { campsiteSlug: string; campsiteName: string; reason?: string }

export type NotificationItem = {
  id: string
  type: NotificationKind
  createdAt: string
  read: boolean
  /** Eylemi yapan üye; silinmiş/bilinmeyen ise null ("Silinmiş üye"). */
  actor: { username: string; displayName: string } | null
  /** Konu başlığı (TOPIC_REPLY, QUOTE) ya da kamp adı (REVIEW_REPLY). Hedef kaldırıldıysa null. */
  subject: string | null
  /**
   * MOD_WARNING: moderatörün uyarı metni. PHOTO_REJECTED: Türkçe red gerekçesi etiketi ("Kampla ilgisiz" vb.).
   * Diğer türlerde null.
   */
  message: string | null
  /** Hedef silinmiş/gizlenmiş: "Bu içerik kaldırıldı", bağlantısız. */
  removed: boolean
  /** Site içi yol (örn. /forum/kat/konu?sayfa=2#g-<id>); kaldırıldıysa null. */
  href: string | null
}

export type NotificationPage = { items: NotificationItem[]; page: number; pageCount: number; total: number; unread: number }

// ---------------------------------------------------------------------------
// Okuma
// ---------------------------------------------------------------------------

export async function countUnread(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, readAt: null, type: { in: [...NOTIFICATION_KINDS] } } })
}

type Row = { id: string; type: string; payload: Prisma.JsonValue; readAt: Date | null; createdAt: Date }

function pstr(payload: Prisma.JsonValue, key: string): string | null {
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const v = (payload as Record<string, Prisma.JsonValue>)[key]
    return typeof v === "string" && v ? v : null
  }
  return null
}

async function hydrate(rows: Row[]): Promise<NotificationItem[]> {
  const ids = (key: string, kinds: readonly string[]) => [...new Set(rows.filter((r) => kinds.includes(r.type)).map((r) => pstr(r.payload, key)).filter((v): v is string => !!v))]
  const forumKinds = ["TOPIC_REPLY", "QUOTE"]
  const fromIds = [...new Set(rows.map((r) => pstr(r.payload, "fromUserId")).filter((v): v is string => !!v))]
  const topicIds = ids("topicId", forumKinds)
  const postIds = ids("postId", forumKinds)
  const reviewIds = ids("reviewId", ["REVIEW_REPLY"])
  const replyIds = ids("replyId", ["REVIEW_REPLY"])

  const [users, topics, posts, reviews, replies] = await Promise.all([
    fromIds.length ? prisma.user.findMany({ where: { id: { in: fromIds }, status: { not: "DELETED" }, deletedAt: null }, select: { id: true, username: true, displayName: true } }) : [],
    topicIds.length ? prisma.forumTopic.findMany({ where: { id: { in: topicIds }, status: "PUBLISHED" }, select: { id: true, title: true, slug: true, category: { select: { slug: true } } } }) : [],
    postIds.length ? prisma.forumPost.findMany({ where: { id: { in: postIds }, status: "PUBLISHED" }, select: { id: true, topicId: true, createdAt: true } }) : [],
    reviewIds.length
      ? prisma.review.findMany({ where: { id: { in: reviewIds }, status: "PUBLISHED", campsite: { status: "PUBLISHED" } }, select: { id: true, campsite: { select: { name: true, slug: true } } } })
      : [],
    replyIds.length ? prisma.reviewReply.findMany({ where: { id: { in: replyIds }, status: "PUBLISHED" }, select: { id: true } }) : [],
  ])
  const userMap = new Map(users.map((u) => [u.id, u]))
  const topicMap = new Map(topics.map((t) => [t.id, t]))
  const postMap = new Map(posts.map((p) => [p.id, p]))
  const reviewMap = new Map(reviews.map((r) => [r.id, r]))
  const replySet = new Set(replies.map((r) => r.id))

  // Sayfa numarası: iletinin konudaki sırası (createdAt, id). Yalnızca görünen en çok 20 öğe için.
  const pages = new Map<string, number>()
  await Promise.all(
    posts.map(async (p) => {
      const n = await prisma.forumPost.count({
        where: { topicId: p.topicId, status: "PUBLISHED", OR: [{ createdAt: { lt: p.createdAt } }, { createdAt: p.createdAt, id: { lte: p.id } }] },
      })
      pages.set(p.id, Math.max(Math.ceil(n / FORUM_PAGE_SIZE), 1))
    }),
  )

  return rows.map((r): NotificationItem => {
    const from = pstr(r.payload, "fromUserId")
    const u = from ? userMap.get(from) : undefined
    const base = {
      id: r.id,
      type: r.type as NotificationKind,
      createdAt: r.createdAt.toISOString(),
      read: r.readAt !== null,
      actor: u ? { username: u.username, displayName: u.displayName } : null,
      message: null as string | null,
    }
    if (r.type === "MOD_WARNING") {
      // Moderatör kimliği üyeye gösterilmez (actor her zaman null).
      return { ...base, actor: null, message: pstr(r.payload, "message") ?? "", subject: null, removed: false, href: null }
    }
    if (r.type === "PHOTO_REJECTED") {
      const slug = pstr(r.payload, "campsiteSlug")
      const code = pstr(r.payload, "reason") as PhotoRejectReason | null
      const label = code ? (PHOTO_REJECT_REASON_LABEL[code] ?? null) : null
      return { ...base, actor: null, message: label, subject: pstr(r.payload, "campsiteName") ?? pstr(r.payload, "topicTitle"), removed: false, href: slug ? `/kamp/${slug}` : pstr(r.payload, "topicPath") }
    }
    if (r.type === "SUGGESTION_APPROVED") {
      const slug = pstr(r.payload, "campsiteSlug")
      return { ...base, actor: null, message: null, subject: pstr(r.payload, "campsiteName"), removed: false, href: slug ? `/kamp/${slug}` : null }
    }
    if (r.type === "SUGGESTION_REJECTED") {
      const code = pstr(r.payload, "reason") as SuggestionRejectReason | null
      const dup = pstr(r.payload, "duplicateSlug")
      return { ...base, actor: null, message: code ? (SUGGESTION_REJECT_REASON_LABEL[code] ?? null) : null, subject: pstr(r.payload, "campsiteName"), removed: false, href: dup ? `/kamp/${dup}` : null }
    }
    if (r.type === "CAMPSITE_EDIT_APPROVED" || r.type === "CAMPSITE_EDIT_REJECTED") {
      const code = pstr(r.payload, "reason") as EditRejectReason | null
      const slug = pstr(r.payload, "campsiteSlug")
      return { ...base, actor: null, message: code ? (EDIT_REJECT_REASON_LABEL[code] ?? null) : null, subject: pstr(r.payload, "campsiteName"), removed: false, href: slug ? `/kamp/${slug}` : null }
    }
    if (r.type === "CLAIM_APPROVED" || r.type === "CLAIM_REJECTED") {
      const code = pstr(r.payload, "reason") as keyof typeof CLAIM_REJECT_REASON_LABEL | null
      const slug = pstr(r.payload, "campsiteSlug")
      return { ...base, actor: null, message: code ? (CLAIM_REJECT_REASON_LABEL[code] ?? null) : null, subject: pstr(r.payload, "campsiteName"), removed: false, href: slug ? `/kamp/${slug}` : null }
    }
    const removed = { ...base, subject: null, removed: true, href: null }
    if (r.type === "REVIEW_REPLY") {
      const review = reviewMap.get(pstr(r.payload, "reviewId") ?? "")
      const replyId = pstr(r.payload, "replyId")
      if (!review || (replyId && !replySet.has(replyId))) return removed
      return { ...base, subject: review.campsite.name, removed: false, href: `/kamp/${review.campsite.slug}#yorum-baslik` }
    }
    const topic = topicMap.get(pstr(r.payload, "topicId") ?? "")
    const postId = pstr(r.payload, "postId") ?? ""
    const post = postMap.get(postId)
    if (!topic || !post || post.topicId !== topic.id) return removed
    const page = pages.get(post.id) ?? 1
    return { ...base, subject: topic.title, removed: false, href: `/forum/${topic.category.slug}/${topic.slug}${page > 1 ? `?sayfa=${page}` : ""}#g-${post.id}` }
  })
}

/** En yeni önce, 20/sayfa. `page` 1 tabanlı; aralık dışıysa kıstırılır. */
export async function listNotifications(userId: string, page: number): Promise<NotificationPage> {
  const where = { userId, type: { in: [...NOTIFICATION_KINDS] } } satisfies Prisma.NotificationWhereInput
  const [total, unread] = await Promise.all([prisma.notification.count({ where }), countUnread(userId)])
  const pageCount = Math.max(Math.ceil(total / NOTIFICATIONS_PAGE_SIZE), 1)
  const current = Math.min(Math.max(Number.isFinite(page) ? Math.floor(page) : 1, 1), pageCount)
  const rows = await prisma.notification.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (current - 1) * NOTIFICATIONS_PAGE_SIZE,
    take: NOTIFICATIONS_PAGE_SIZE,
    select: { id: true, type: true, payload: true, readAt: true, createdAt: true },
  })
  return { items: await hydrate(rows), page: current, pageCount, total, unread }
}

/**
 * Yalnızca SAHİBİNİN bildirimini okundu işaretler ve hedef yolunu döndürür. Başkasının/olmayan kimlik: null
 * (sahiplik sorguda: `where: { id, userId }`; varlık bilgisi sızmaz).
 */
export async function openNotification(userId: string, id: string): Promise<{ href: string | null } | null> {
  const row = await prisma.notification.findFirst({ where: { id, userId, type: { in: [...NOTIFICATION_KINDS] } }, select: { id: true, type: true, payload: true, readAt: true, createdAt: true } })
  if (!row) return null
  if (!row.readAt) await prisma.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } })
  const [item] = await hydrate([row])
  return { href: item.href }
}

export async function markAllRead(userId: string): Promise<number> {
  const res = await prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } })
  return res.count
}

// ---------------------------------------------------------------------------
// Yazma
// ---------------------------------------------------------------------------

export type NotifyArgs = {
  type: ReplyNotificationKind
  recipientIds: string[]
  /** Eylemi yapan; alıcılardan her zaman çıkarılır. */
  actorId: string
  /** Kayıt yükü; kısma anahtarı (`topicId` ya da `reviewId`) bulunmalı. */
  payload: Record<string, string>
  throttle: { key: "topicId" | "reviewId"; value: string }
  /** E-posta içeriği: konu/kamp adı, ≤160 karakter düz metin alıntı, site içi yol (başında /). */
  email: { subject: string; excerpt: string; path: string }
}

type Recipient = { id: string; email: string; emailVerified: Date | null }

const THROTTLE_GROUP: Record<ReplyNotificationKind, ReplyNotificationKind[]> = {
  TOPIC_REPLY: ["TOPIC_REPLY", "QUOTE"],
  QUOTE: ["TOPIC_REPLY", "QUOTE"],
  REVIEW_REPLY: ["REVIEW_REPLY"],
}

const emailPrefKey = (t: ReplyNotificationKind) => (t === "REVIEW_REPLY" ? "notifyEmailReviewReply" : "notifyEmailTopicReply")
const inAppPrefKey = (t: ReplyNotificationKind) => (t === "REVIEW_REPLY" ? "notifyInAppReviewReply" : "notifyInAppTopicReply")

/**
 * Site içi kayıtları yazar (tercih kapalıysa YAZMAZ; kayıt yoksa e-posta da yok) ve e-postayı yanıttan sonra arka planda
 * gönderir. Silinmiş ve süresi dolmamış askıdaki üyelere kayıt yazılmaz. Yazılan kayıt sayısını döndürür.
 * Çağıran hatayı yakalamalıdır (eylem geri alınmaz).
 */
export async function notifyUsers(args: NotifyArgs, opts: { schedule?: (label: string, fn: () => Promise<unknown>) => void } = {}): Promise<number> {
  const ids = [...new Set(args.recipientIds)].filter((id) => id !== args.actorId)
  if (ids.length === 0) return 0
  const now = new Date()
  const users = await prisma.user.findMany({
    where: { id: { in: ids }, deletedAt: null, OR: [{ status: "ACTIVE" }, { status: "SUSPENDED", suspendedUntil: { lte: now } }] },
    select: { id: true, email: true, emailVerified: true, status: true, notifyEmailTopicReply: true, notifyEmailReviewReply: true, notifyInAppTopicReply: true, notifyInAppReviewReply: true },
  })
  const inApp = users.filter((u) => u[inAppPrefKey(args.type)])
  if (inApp.length === 0) return 0
  const data = inApp.map((u) => ({ userId: u.id, type: args.type, payload: args.payload as Prisma.InputJsonObject }))
  const created: { id: string; userId: string }[] = []
  for (let i = 0; i < data.length; i += 500) {
    created.push(...(await prisma.notification.createManyAndReturn({ data: data.slice(i, i + 500), select: { id: true, userId: true } })))
  }
  const emailable = inApp.filter((u) => u.status === "ACTIVE" && u.emailVerified && u[emailPrefKey(args.type)])
  // Testlerde (NODE_ENV=test) e-posta yalnızca `opts.schedule` verilirse planlanır (başka testler Mailpit'i doldurmasın).
  const schedule = opts.schedule ?? (process.env.NODE_ENV !== "test" ? runInBackground : undefined)
  if (emailable.length > 0 && schedule) {
    const recipients: Recipient[] = emailable.map((u) => ({ id: u.id, email: u.email, emailVerified: u.emailVerified }))
    schedule("bildirim e-postası", () => emailNotifications(args, recipients, created))
  }
  return created.length
}

/**
 * E-posta gönderimi (dışa açık: testler doğrudan çağırır). Kısma: aynı konu/yorum için okunmamış VE e-postası gitmiş
 * bir bildirim varsa (yeni kayıt hariç) yeni e-posta gitmez. Gönderilince `emailedAt` yazılır; hata loglanır.
 */
export async function emailNotifications(args: NotifyArgs, recipients: Recipient[], created: { id: string; userId: string }[]): Promise<number> {
  if (recipients.length === 0) return 0
  const userIds = recipients.map((r) => r.id)
  const newIds = created.map((c) => c.id)
  const throttled = await prisma.notification.findMany({
    where: {
      userId: { in: userIds },
      id: { notIn: newIds },
      readAt: null,
      emailedAt: { not: null },
      type: { in: THROTTLE_GROUP[args.type] },
      payload: { path: [args.throttle.key], equals: args.throttle.value },
    },
    select: { userId: true },
  })
  const skip = new Set(throttled.map((t) => t.userId))
  const actor = await prisma.user.findUnique({ where: { id: args.actorId }, select: { displayName: true } })
  const site = getEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")
  const content = notificationMail({
    kind: args.type,
    actor: actor?.displayName ?? "Bir üye",
    subject: args.email.subject,
    excerpt: args.email.excerpt.slice(0, 160),
    url: `${site}${args.email.path}`,
    prefsUrl: `${site}/hesap#bildirim-tercihleri`,
  })
  let sent = 0
  for (const r of recipients) {
    if (skip.has(r.id) || !r.emailVerified) continue
    const rec = created.find((c) => c.userId === r.id)
    if (!rec) continue
    if (await sendMailSafe(r.email, content, `bildirim ${args.type}`)) {
      sent++
      await prisma.notification.update({ where: { id: rec.id }, data: { emailedAt: new Date() } }).catch((err) => console.error("[notifications] emailedAt yazılamadı", err))
    }
  }
  return sent
}
