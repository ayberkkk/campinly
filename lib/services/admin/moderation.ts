import "server-only"
import { assertCan, can, type AuthzUser, type Role } from "@/lib/authz"
import { type AdminReportTarget, REPORT_TARGET_LABEL } from "@/lib/admin-labels"
import { prisma } from "@/lib/db"
import { Prisma } from "@/lib/generated/prisma/client"
import { campsiteTag } from "@/lib/services/campsites"
import { evaluateBadges } from "@/lib/services/badges"
import { plainExcerpt, recomputeTopic, topicWriteTags } from "@/lib/services/forum"
import { markPostPhotosDeleted } from "@/lib/services/forum-photos"
import { userTag } from "@/lib/services/profile"
import { recomputeCampsiteStats } from "@/lib/services/reviews"
import { deleteObject } from "@/lib/storage/s3"
import { publicUrl } from "@/lib/storage/url"
import { avatarUrl } from "@/lib/ui/avatar"
import { writeAudit } from "./audit"
import { NoOpenReportsError, TargetNotFoundError, UnsupportedTargetError } from "./errors"
import { assertFreshCan, assertOneOf, assertTargetType, CAMP_NAME_SELECT, campDisplayName, photoStorageKeys, recountPhotos } from "./shared"

export { NoOpenReportsError, TargetNotFoundError, UnsupportedTargetError }

/**
 * Şikâyet kuyruğu ve içerik moderasyonu (aşama f, dilim 1). Yetki: servis `assertCan` ile kendisi de denetler
 * (action katmanı da `can()` + canlı kullanıcıyla). Her eylem tek transaction'da: durum + sayaçlar + şikâyet kapatma + AuditLog.
 * Dönüşteki `tags`, çağıran server action'ın `updateTag` ile geçersiz kılacağı önbellek etiketleridir.
 * Depo nesneleri (fotoğraf silme) commit SONRASI silinir; hata loglanır.
 * BİLİNÇLİ: içerik moderasyonunda hedef ROL kısıtı yoktur (moderatör, admin/moderatör yazarın içeriğini de gizleyip silebilir;
 * içerik eylemi kişiye değil içeriğe uygulanır). Rol kısıtı yalnızca kişiye uygulanan eylemlerde (uyar/askı/rol/silme) vardır.
 * Her transaction başında aktör canlı DB durumuyla yeniden doğrulanır (bayat oturum rolü işe yaramaz).
 */

export type ReportStatusValue = "OPEN" | "RESOLVED" | "DISMISSED"
export type ContentState = "PUBLISHED" | "HIDDEN" | "DELETED" | "PENDING" | "MISSING"
export type ModOp = "hide" | "restore" | "delete"

/** İçeriğin mevcut durumu bu geçişe izin vermiyor (zaten gizli, silinmiş vb.). */
export class InvalidStateError extends Error {
  constructor(public state: ContentState) {
    super(`Geçersiz durum: ${state}`)
  }
}

type Tx = Prisma.TransactionClient

// ---------------------------------------------------------------------------
// Önizleme (şikâyet hedefinin yalın görünümü)
// ---------------------------------------------------------------------------

export type ReportPreview = {
  found: boolean
  state: ContentState
  typeLabel: string
  /** Konu başlığı / kamp adı / kullanıcı adı. */
  title: string | null
  /** Düz metin ~300 karakter. */
  excerpt: string | null
  /** Fotoğraf için 320 px görsel adresi. */
  imageUrl: string | null
  author: { id: string; username: string; displayName: string; avatar: string | null; href: string } | null
  /** Herkese açık bağlam bağlantısı (kamp `#y-<id>`, forum `#g-<id>`); hedef yoksa null. */
  contextHref: string | null
  /** Bu viewer'ın bu hedef için görebileceği eylemler. */
  actions: { hide: boolean; restore: boolean; delete: boolean; warnAuthor: boolean; suspendAuthor: boolean }
}

type Brief = Omit<ReportPreview, "actions"> & { authorRole: Role | null }

function squash(s: string | null | undefined, max = 300): string | null {
  const t = (s ?? "").replace(/\s+/g, " ").trim()
  if (!t) return null
  return t.length > max ? `${t.slice(0, max).trimEnd()}…` : t
}

type AuthorRow = { id: string; username: string; displayName: string; avatarKey: string | null; image: string | null; status: string; role: Role }
const AUTHOR_SELECT = { id: true, username: true, displayName: true, avatarKey: true, image: true, status: true, role: true } as const

function authorOf(a: AuthorRow): NonNullable<ReportPreview["author"]> {
  const gone = a.status === "DELETED"
  return { id: a.id, username: a.username, displayName: gone ? "Silinmiş üye" : a.displayName, avatar: gone ? null : avatarUrl(a), href: `/admin/kullanicilar/${a.id}` }
}

const keyOf = (type: string, id: string) => `${type}:${id}`

function missing(type: AdminReportTarget): Brief {
  return { found: false, state: "MISSING", typeLabel: REPORT_TARGET_LABEL[type], title: null, excerpt: null, imageUrl: null, author: null, authorRole: null, contextHref: null }
}

/** Hedefleri tür başına tek sorguyla önizler (N+1 yok). */
async function loadBriefs(targets: { type: AdminReportTarget; id: string }[]): Promise<Map<string, Brief>> {
  const ids = (t: AdminReportTarget) => targets.filter((x) => x.type === t).map((x) => x.id)
  const out = new Map<string, Brief>()
  for (const t of targets) out.set(keyOf(t.type, t.id), missing(t.type))
  const put = (type: AdminReportTarget, id: string, b: Omit<Brief, "found" | "typeLabel">) => out.set(keyOf(type, id), { found: true, typeLabel: REPORT_TARGET_LABEL[type], ...b })

  const [reviews, replies, topics, posts, photos, users, camps] = await Promise.all([
    ids("REVIEW").length
      ? prisma.review.findMany({ where: { id: { in: ids("REVIEW") } }, select: { id: true, body: true, status: true, campsite: { select: { slug: true, ...CAMP_NAME_SELECT } }, author: { select: AUTHOR_SELECT } } })
      : [],
    ids("REVIEW_REPLY").length
      ? prisma.reviewReply.findMany({
          where: { id: { in: ids("REVIEW_REPLY") } },
          select: { id: true, body: true, status: true, reviewId: true, review: { select: { campsite: { select: { slug: true, ...CAMP_NAME_SELECT } } } }, author: { select: AUTHOR_SELECT } },
        })
      : [],
    ids("FORUM_TOPIC").length
      ? prisma.forumTopic.findMany({
          where: { id: { in: ids("FORUM_TOPIC") } },
          select: { id: true, title: true, slug: true, status: true, category: { select: { slug: true } }, author: { select: AUTHOR_SELECT }, posts: { where: { isFirstPost: true }, take: 1, select: { id: true, body: true } } },
        })
      : [],
    ids("FORUM_POST").length
      ? prisma.forumPost.findMany({
          where: { id: { in: ids("FORUM_POST") } },
          select: { id: true, body: true, status: true, topic: { select: { title: true, slug: true, category: { select: { slug: true } } } }, author: { select: AUTHOR_SELECT } },
        })
      : [],
    ids("PHOTO").length
      ? prisma.photo.findMany({
          where: { id: { in: ids("PHOTO") } },
          select: { id: true, caption: true, status: true, storageKey: true, variants: true, campsite: { select: { slug: true, ...CAMP_NAME_SELECT } }, uploader: { select: AUTHOR_SELECT } },
        })
      : [],
    ids("USER").length ? prisma.user.findMany({ where: { id: { in: ids("USER") } }, select: { ...AUTHOR_SELECT, bio: true } }) : [],
    ids("CAMPSITE").length ? prisma.campsite.findMany({ where: { id: { in: ids("CAMPSITE") } }, select: { id: true, name: true, kind: true, slug: true, status: true, district: { select: { name: true } }, province: { select: { name: true } } } }) : [],
  ])

  const stateOf = (s: string): ContentState => (s === "PUBLISHED" || s === "HIDDEN" || s === "DELETED" || s === "PENDING" ? s : "PUBLISHED")
  for (const r of reviews) {
    put("REVIEW", r.id, { state: stateOf(r.status), title: campDisplayName(r.campsite), excerpt: squash(r.body) || "Yalnızca puan verdi.", imageUrl: null, author: authorOf(r.author), authorRole: r.author.role, contextHref: `/kamp/${r.campsite.slug}#y-${r.id}` })
  }
  for (const r of replies) {
    put("REVIEW_REPLY", r.id, { state: stateOf(r.status), title: campDisplayName(r.review.campsite), excerpt: squash(r.body), imageUrl: null, author: authorOf(r.author), authorRole: r.author.role, contextHref: `/kamp/${r.review.campsite.slug}#y-${r.reviewId}` })
  }
  for (const t of topics) {
    put("FORUM_TOPIC", t.id, { state: stateOf(t.status), title: t.title, excerpt: t.posts[0] ? plainExcerpt(t.posts[0].body, 300) || null : null, imageUrl: null, author: authorOf(t.author), authorRole: t.author.role, contextHref: `/forum/${t.category.slug}/${t.slug}${t.posts[0] ? `#g-${t.posts[0].id}` : ""}` })
  }
  for (const p of posts) {
    put("FORUM_POST", p.id, { state: stateOf(p.status), title: p.topic.title, excerpt: plainExcerpt(p.body, 300) || null, imageUrl: null, author: authorOf(p.author), authorRole: p.author.role, contextHref: `/forum/${p.topic.category.slug}/${p.topic.slug}#g-${p.id}` })
  }
  for (const p of photos) {
    const v = (p.variants ?? {}) as Record<string, string>
    put("PHOTO", p.id, {
      state: stateOf(p.status),
      title: p.campsite ? campDisplayName(p.campsite) : null,
      excerpt: squash(p.caption),
      // Silinmiş fotoğrafın depo nesnesi yoktur: görsel verilmez.
      imageUrl: p.status === "DELETED" ? null : publicUrl(v["320"] ?? v["800"] ?? p.storageKey),
      author: p.uploader ? authorOf(p.uploader) : null,
      authorRole: p.uploader?.role ?? null,
      contextHref: p.campsite ? `/kamp/${p.campsite.slug}` : null,
    })
  }
  for (const u of users) {
    put("USER", u.id, {
      state: u.status === "DELETED" ? "DELETED" : "PUBLISHED",
      title: `@${u.username}`,
      excerpt: squash(u.bio),
      imageUrl: null,
      author: authorOf(u),
      authorRole: u.role,
      contextHref: u.status === "ACTIVE" ? `/u/${u.username}` : null,
    })
  }
  for (const c of camps) {
    put("CAMPSITE", c.id, { state: c.status === "PUBLISHED" ? "PUBLISHED" : c.status === "HIDDEN" ? "HIDDEN" : "DELETED", title: campDisplayName(c), excerpt: null, imageUrl: null, author: null, authorRole: null, contextHref: c.status === "PUBLISHED" ? `/kamp/${c.slug}` : null })
  }
  return out
}

function previewFor(viewer: AuthzUser, type: AdminReportTarget, brief: Brief): ReportPreview {
  const { authorRole, ...rest } = brief
  const supported = brief.found && type !== "USER" && type !== "CAMPSITE"
  const target = brief.author && authorRole ? { id: brief.author.id, role: authorRole } : undefined
  const live = !!brief.author && brief.author.displayName !== "Silinmiş üye"
  return {
    ...rest,
    actions: {
      hide: supported && brief.state === "PUBLISHED" && can(viewer, "content.hide"),
      restore: supported && brief.state === "HIDDEN" && can(viewer, "content.hide"),
      delete: supported && (brief.state === "PUBLISHED" || brief.state === "HIDDEN" || brief.state === "PENDING") && can(viewer, "content.delete"),
      warnAuthor: live && !!target && brief.state !== "MISSING" && can(viewer, "user.warn", { targetUser: target }),
      suspendAuthor: live && !!target && brief.state !== "MISSING" && can(viewer, "user.suspend", { targetUser: target }),
    },
  }
}

// ---------------------------------------------------------------------------
// Şikâyet listesi (hedef bazında gruplu)
// ---------------------------------------------------------------------------

export const REPORT_PAGE_SIZE = 20

export type ReportGroup = {
  /** `${targetType}:${targetId}` */
  key: string
  targetType: AdminReportTarget
  targetId: string
  status: ReportStatusValue
  reportCount: number
  /** Neden → adet (çoktan aza). Etiketler: `REPORT_REASON_SHORT_LABEL` / `REPORT_REASON_LABEL`. */
  reasons: { reason: "SPAM" | "HAKARET" | "YANLIS_BILGI" | "TELIF" | "DIGER"; count: number }[]
  /** Şikâyet edenlerin notları (en çok 5, yeniden eskiye). Şikâyet eden kimliği/e-postası verilmez. */
  notes: string[]
  firstAt: string
  lastAt: string
  preview: ReportPreview
}

export type ReportGroupPage = { items: ReportGroup[]; total: number; page: number; pageCount: number; pageSize: number }

export async function listReportGroups(
  viewer: AuthzUser,
  filter: { status?: ReportStatusValue; targetType?: AdminReportTarget; page?: number } = {},
): Promise<ReportGroupPage> {
  assertCan(viewer, "report.handle")
  const status = filter.status ?? "OPEN"
  assertOneOf(status, ["OPEN", "RESOLVED", "DISMISSED"] as const)
  if (filter.targetType !== undefined) assertTargetType(filter.targetType)
  const typeSql = filter.targetType ? Prisma.sql`AND "targetType" = ${filter.targetType}::"ReportTargetType"` : Prisma.empty
  const base = Prisma.sql`FROM "Report" WHERE "status" = ${status}::"ReportStatus" ${typeSql}`
  const [{ n }] = await prisma.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM (SELECT 1 ${base} GROUP BY "targetType", "targetId") g`
  const pageCount = Math.max(Math.ceil(n / REPORT_PAGE_SIZE), 1)
  const page = Math.min(Math.max(Math.trunc(filter.page ?? 1) || 1, 1), pageCount)
  const order = status === "OPEN" ? Prisma.sql`cnt DESC, "firstAt" ASC, "targetId" ASC` : Prisma.sql`"lastAt" DESC, "targetId" ASC`
  const groups = await prisma.$queryRaw<{ targetType: AdminReportTarget; targetId: string; cnt: number; firstAt: Date; lastAt: Date }[]>`
    SELECT "targetType"::text AS "targetType", "targetId", count(*)::int AS cnt, min("createdAt") AS "firstAt", max("createdAt") AS "lastAt"
    ${base} GROUP BY "targetType", "targetId" ORDER BY ${order} LIMIT ${REPORT_PAGE_SIZE} OFFSET ${(page - 1) * REPORT_PAGE_SIZE}`
  if (groups.length === 0) return { items: [], total: n, page, pageCount, pageSize: REPORT_PAGE_SIZE }

  const [reports, briefs] = await Promise.all([
    prisma.report.findMany({
      where: { status, OR: groups.map((g) => ({ targetType: g.targetType, targetId: g.targetId })) },
      orderBy: { createdAt: "desc" },
      select: { targetType: true, targetId: true, reason: true, note: true },
    }),
    loadBriefs(groups.map((g) => ({ type: g.targetType, id: g.targetId }))),
  ])
  const byKey = new Map<string, typeof reports>()
  for (const r of reports) {
    const k = keyOf(r.targetType, r.targetId)
    const arr = byKey.get(k)
    if (arr) arr.push(r)
    else byKey.set(k, [r])
  }
  const items = groups.map((g): ReportGroup => {
    const k = keyOf(g.targetType, g.targetId)
    const rs = byKey.get(k) ?? []
    const counts = new Map<string, number>()
    for (const r of rs) counts.set(r.reason, (counts.get(r.reason) ?? 0) + 1)
    return {
      key: k,
      targetType: g.targetType,
      targetId: g.targetId,
      status,
      reportCount: g.cnt,
      reasons: [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([reason, count]) => ({ reason: reason as ReportGroup["reasons"][number]["reason"], count })),
      notes: rs.map((r) => r.note?.trim()).filter((v): v is string => !!v).slice(0, 5),
      firstAt: g.firstAt.toISOString(),
      lastAt: g.lastAt.toISOString(),
      preview: previewFor(viewer, g.targetType, briefs.get(k) ?? missing(g.targetType)),
    }
  })
  return { items, total: n, page, pageCount, pageSize: REPORT_PAGE_SIZE }
}

// ---------------------------------------------------------------------------
// İçerik eylemleri
// ---------------------------------------------------------------------------

export type ModerateInput = { targetType: AdminReportTarget; targetId: string; op: ModOp; reason?: string; ip?: string | null }
export type ModerateResult = {
  /** İçeriğin yeni durumu. */
  state: ContentState
  /** Kapanan açık şikâyet sayısı (gizle/sil). */
  resolvedReports: number
  /** Çağıranın `updateTag` ile geçersiz kılacağı etiketler. */
  tags: string[]
}

type Status = "PUBLISHED" | "HIDDEN" | "DELETED" | "PENDING"

function nextStatus(current: Status, op: ModOp): Status {
  if (op === "hide" && current === "PUBLISHED") return "HIDDEN"
  if (op === "restore" && current === "HIDDEN") return "PUBLISHED"
  if (op === "delete" && current !== "DELETED") return "DELETED"
  throw new InvalidStateError(current)
}

const ACTION_PREFIX: Partial<Record<AdminReportTarget, string>> = {
  REVIEW: "review",
  REVIEW_REPLY: "review_reply",
  FORUM_TOPIC: "forum_topic",
  FORUM_POST: "forum_post",
  PHOTO: "photo",
}

/** Bu içeriğin en son gizlenmesinde yazılan denetim kaydının metadata'sı (geri yayınlamada eski durumu bilmek için). */
async function lastHideMeta(tx: Tx, prefix: string, targetId: string): Promise<Record<string, unknown>> {
  const row = await tx.auditLog.findFirst({ where: { action: `${prefix}.hide`, targetId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { metadata: true } })
  return row?.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata) ? (row.metadata as Record<string, unknown>) : {}
}

/**
 * Yazarın approvedPostCount sayacı. YALNIZCA gerçekten katkı olarak sayılmış içerik için oynar: yayından düşerken (−1, 0'ın altına
 * inmez) `eligible` ise düşer ve düşüp düşmediği (`adjusted`) denetim kaydına yazılır; yeniden yayınlamada ancak son gizleme
 * gerçekten düşmüşse (+1) geri eklenir. Böylece clamp'lenmiş ya da hiç sayılmamış içerik gidiş-dönüşte sayacı şişirmez.
 */
async function adjustApproved(tx: Tx, userId: string | null, from: Status, to: Status, eligible: boolean, lastHide: Record<string, unknown>): Promise<boolean | undefined> {
  if (!userId) return undefined
  if (from === "PUBLISHED" && to !== "PUBLISHED") {
    if (!eligible) return false
    return (await tx.user.updateMany({ where: { id: userId, approvedPostCount: { gt: 0 } }, data: { approvedPostCount: { decrement: 1 } } })).count > 0
  }
  if (from !== "PUBLISHED" && to === "PUBLISHED" && lastHide.approvedAdjusted === true) {
    await tx.user.update({ where: { id: userId }, data: { approvedPostCount: { increment: 1 } } })
  }
  return undefined
}

type Change = {
  from: Status
  to: Status
  authorId: string | null
  tags: string[]
  /** Aynı içeriği temsil eden tüm (tür, kimlik) çiftleri: şikâyetleri bunlar üzerinden kapatılır. */
  reportTargets: { targetType: AdminReportTarget; targetId: string }[]
  extra?: Record<string, string | number | boolean | null | undefined>
  storageKeys?: string[]
  badgeUserId?: string
}

async function applyReview(tx: Tx, id: string, op: ModOp): Promise<Change> {
  await tx.$queryRaw`SELECT "id" FROM "Review" WHERE "id" = ${id} FOR UPDATE`
  const r = await tx.review.findUnique({ where: { id }, select: { status: true, authorId: true, campsiteId: true, campsite: { select: { slug: true } } } })
  if (!r) throw new TargetNotFoundError()
  const to = nextStatus(r.status, op)
  await tx.$queryRaw`SELECT "id" FROM "Campsite" WHERE "id" = ${r.campsiteId} FOR UPDATE`
  await tx.review.update({ where: { id }, data: { status: to } })
  const approvedAdjusted = await adjustApproved(tx, r.authorId, r.status, to, true, op === "restore" ? await lastHideMeta(tx, "review", id) : {})
  await recomputeCampsiteStats(tx, r.campsiteId)
  return { from: r.status, to, authorId: r.authorId, tags: [campsiteTag(r.campsite.slug), userTag(r.authorId)], reportTargets: [{ targetType: "REVIEW", targetId: id }], extra: { campsiteId: r.campsiteId, approvedAdjusted } }
}

async function applyReply(tx: Tx, id: string, op: ModOp): Promise<Change> {
  const r = await tx.reviewReply.findUnique({ where: { id }, select: { status: true, authorId: true, review: { select: { campsite: { select: { slug: true } } } } } })
  if (!r) throw new TargetNotFoundError()
  const to = nextStatus(r.status, op)
  const res = await tx.reviewReply.updateMany({ where: { id, status: r.status }, data: { status: to } })
  if (res.count === 0) throw new InvalidStateError(r.status) // eşzamanlı değişiklik
  return { from: r.status, to, authorId: r.authorId, tags: [campsiteTag(r.review.campsite.slug), userTag(r.authorId)], reportTargets: [{ targetType: "REVIEW_REPLY", targetId: id }] }
}

/** Konu ya da ileti. Açılış iletisi ve konu TEK birim sayılır: biri değişince diğeri de aynı duruma geçer. */
async function applyForum(tx: Tx, type: "FORUM_TOPIC" | "FORUM_POST", id: string, op: ModOp): Promise<Change> {
  let topicId: string
  if (type === "FORUM_TOPIC") {
    topicId = id
  } else {
    const p = await tx.forumPost.findUnique({ where: { id }, select: { topicId: true } })
    if (!p) throw new TargetNotFoundError()
    topicId = p.topicId
  }
  await tx.$queryRaw`SELECT "id" FROM "ForumTopic" WHERE "id" = ${topicId} FOR UPDATE`
  const topic = await tx.forumTopic.findUnique({
    where: { id: topicId },
    select: { id: true, status: true, authorId: true, category: { select: { slug: true } }, campsite: { select: { slug: true } }, posts: { where: { isFirstPost: true }, take: 1, select: { id: true, status: true, authorId: true } } },
  })
  if (!topic) throw new TargetNotFoundError()
  const first = topic.posts[0] ?? null

  let post: { id: string; status: Status; authorId: string } | null = null
  if (type === "FORUM_POST") {
    post = (await tx.forumPost.findUnique({ where: { id }, select: { id: true, status: true, authorId: true } })) ?? null
    if (!post) throw new TargetNotFoundError()
  }
  const isFirst = type === "FORUM_TOPIC" || (post !== null && first?.id === post.id)
  const tags = [...topicWriteTags({ id: topic.id, categorySlug: topic.category.slug }), userTag(topic.authorId)]
  if (topic.campsite) tags.push(campsiteTag(topic.campsite.slug))

  if (isFirst) {
    const from: Status = type === "FORUM_TOPIC" ? topic.status : post!.status
    const to = nextStatus(from, op)
    await tx.forumTopic.update({ where: { id: topic.id }, data: { status: to } })
    if (first) await tx.forumPost.update({ where: { id: first.id }, data: { status: to } })
    await recomputeTopic(tx, topic.id)
    const reportTargets: Change["reportTargets"] = [{ targetType: "FORUM_TOPIC", targetId: topic.id }]
    if (first) reportTargets.push({ targetType: "FORUM_POST", targetId: first.id })
    const storageKeys = to === "DELETED" ? await markPostPhotosDeleted(tx, { topicId: topic.id }) : undefined
    return { from, to, authorId: topic.authorId, tags, reportTargets, extra: { topicId: topic.id, topicAlsoChanged: true }, storageKeys }
  }
  const from = post!.status
  const to = nextStatus(from, op)
  await tx.forumPost.update({ where: { id: post!.id }, data: { status: to } })
  await recomputeTopic(tx, topic.id)
  tags.push(userTag(post!.authorId)) // ileti yazarının profili (son iletiler/sayaç)
  const storageKeys = to === "DELETED" ? await markPostPhotosDeleted(tx, { id: post!.id }) : undefined
  return { from, to, authorId: post!.authorId, tags, reportTargets: [{ targetType: "FORUM_POST", targetId: post!.id }], extra: { topicId: topic.id }, storageKeys }
}

async function applyPhoto(tx: Tx, id: string, op: ModOp): Promise<Change> {
  await tx.$queryRaw`SELECT "id" FROM "Photo" WHERE "id" = ${id} FOR UPDATE`
  const p = await tx.photo.findUnique({ where: { id }, select: { status: true, uploaderId: true, campsiteId: true, storageKey: true, variants: true, campsite: { select: { slug: true, coverPhotoId: true } }, forumPost: { select: { topic: { select: { id: true, category: { select: { slug: true } } } } } } } })
  if (!p) throw new TargetNotFoundError()
  const to = nextStatus(p.status, op)
  if (p.campsiteId) await tx.$queryRaw`SELECT "id" FROM "Campsite" WHERE "id" = ${p.campsiteId} FOR UPDATE`
  await tx.photo.update({ where: { id }, data: { status: to } })
  const last = op === "restore" ? await lastHideMeta(tx, "photo", id) : {}
  let clearedCover: string | undefined
  if (to !== "PUBLISHED" && p.campsiteId && p.campsite?.coverPhotoId === id) {
    await tx.campsite.update({ where: { id: p.campsiteId }, data: { coverPhotoId: null } })
    clearedCover = id // eski kapak denetim kaydında: yeniden yayınlamada geri konur
  } else if (op === "restore" && p.campsiteId && p.campsite?.coverPhotoId === null && last.clearedCoverPhotoId === id) {
    await tx.campsite.update({ where: { id: p.campsiteId }, data: { coverPhotoId: id } })
  }
  if (p.campsiteId) await recountPhotos(tx, p.campsiteId)
  // Doğrudan PUBLISHED yüklenmiş fotoğraf sayaca hiç girmedi; yalnızca onay kuyruğundan geçenler (photo.approve kaydı) sayılır.
  const counted = p.status === "PUBLISHED" && p.uploaderId ? (await tx.auditLog.count({ where: { action: "photo.approve", targetId: id } })) > 0 : false
  const approvedAdjusted = await adjustApproved(tx, p.uploaderId, p.status, to, counted, last)
  const tags = p.uploaderId ? [userTag(p.uploaderId)] : []
  if (p.campsite) tags.push(campsiteTag(p.campsite.slug))
  if (p.forumPost) tags.push(...topicWriteTags({ id: p.forumPost.topic.id, categorySlug: p.forumPost.topic.category.slug }))
  return {
    from: p.status,
    to,
    authorId: p.uploaderId,
    tags,
    reportTargets: [{ targetType: "PHOTO", targetId: id }],
    extra: { campsiteId: p.campsiteId, approvedAdjusted, clearedCoverPhotoId: clearedCover },
    storageKeys: to === "DELETED" ? photoStorageKeys(p) : undefined,
    badgeUserId: op === "restore" && p.uploaderId ? p.uploaderId : undefined,
  }
}

/** Gizle / sil / yeniden yayınla. Hedef USER ya da CAMPSITE ise `UnsupportedTargetError`. */
export async function moderateContent(actor: AuthzUser, input: ModerateInput): Promise<ModerateResult> {
  assertOneOf(input.op, ["hide", "restore", "delete"] as const)
  assertTargetType(input.targetType)
  const needed = input.op === "delete" ? "content.delete" : "content.hide"
  assertCan(actor, needed)
  const { targetType, targetId, op } = input
  const prefix = ACTION_PREFIX[targetType]
  if (!prefix) throw new UnsupportedTargetError()

  const result = await prisma.$transaction(async (tx) => {
    await assertFreshCan(tx, actor, needed)
    let change: Change
    switch (targetType) {
      case "REVIEW":
        change = await applyReview(tx, targetId, op)
        break
      case "REVIEW_REPLY":
        change = await applyReply(tx, targetId, op)
        break
      case "FORUM_TOPIC":
      case "FORUM_POST":
        change = await applyForum(tx, targetType, targetId, op)
        break
      default:
        change = await applyPhoto(tx, targetId, op)
    }
    let resolvedReports = 0
    if (op !== "restore") {
      resolvedReports = (
        await tx.report.updateMany({
          where: { status: "OPEN", OR: change.reportTargets },
          data: { status: "RESOLVED", handledById: actor.id, handledAt: new Date(), resolution: op === "hide" ? "hidden" : "deleted" },
        })
      ).count
    }
    await writeAudit(tx, {
      actorId: actor.id,
      action: `${prefix}.${op === "hide" ? "hide" : op === "restore" ? "restore" : "delete"}`,
      targetType,
      targetId,
      metadata: { reason: input.reason, targetUserId: change.authorId, resolvedReports, ...change.extra },
      ip: input.ip,
    })
    return { change, resolvedReports }
  })

  if (result.change.storageKeys?.length) {
    const settled = await Promise.allSettled(result.change.storageKeys.map((k) => deleteObject(k)))
    const failed = settled.filter((s) => s.status === "rejected").length
    if (failed) console.error(`[moderation] ${failed}/${settled.length} depo nesnesi silinemedi (fotoğraf ${targetId})`)
  }
  if (result.change.badgeUserId) await evaluateBadges(result.change.badgeUserId)
  return { state: result.change.to, resolvedReports: result.resolvedReports, tags: [...new Set(result.change.tags)] }
}

// ---------------------------------------------------------------------------
// Şikâyeti kapatma (içerik dokunulmaz)
// ---------------------------------------------------------------------------

/** Hedefin yazarı (denetim kaydındaki `targetUserId` için); yoksa null. */
async function authorIdOf(tx: Tx, type: AdminReportTarget, id: string): Promise<string | null> {
  switch (type) {
    case "REVIEW":
      return (await tx.review.findUnique({ where: { id }, select: { authorId: true } }))?.authorId ?? null
    case "REVIEW_REPLY":
      return (await tx.reviewReply.findUnique({ where: { id }, select: { authorId: true } }))?.authorId ?? null
    case "FORUM_TOPIC":
      return (await tx.forumTopic.findUnique({ where: { id }, select: { authorId: true } }))?.authorId ?? null
    case "FORUM_POST":
      return (await tx.forumPost.findUnique({ where: { id }, select: { authorId: true } }))?.authorId ?? null
    case "PHOTO":
      return (await tx.photo.findUnique({ where: { id }, select: { uploaderId: true } }))?.uploaderId ?? null
    case "USER":
      return id
    default:
      return null
  }
}

export type CloseReportsResult = { closed: number; tags: string[] }

/**
 * Hedefin tüm AÇIK şikâyetlerini kapatır: `dismiss` → DISMISSED ("Reddet"), `resolve` → RESOLVED ("Çözüldü olarak kapat";
 * USER/CAMPSITE hedefleri ve hedefi kalmamış kayıtlar için). Açık şikâyet yoksa `NoOpenReportsError`.
 */
export async function closeReports(
  actor: AuthzUser,
  input: { targetType: AdminReportTarget; targetId: string; mode: "dismiss" | "resolve"; reason?: string; ip?: string | null },
): Promise<CloseReportsResult> {
  assertOneOf(input.mode, ["dismiss", "resolve"] as const)
  assertTargetType(input.targetType)
  assertCan(actor, "report.handle")
  const closed = await prisma.$transaction(async (tx) => {
    await assertFreshCan(tx, actor, "report.handle")
    const res = await tx.report.updateMany({
      where: { status: "OPEN", targetType: input.targetType, targetId: input.targetId },
      data: { status: input.mode === "dismiss" ? "DISMISSED" : "RESOLVED", handledById: actor.id, handledAt: new Date(), resolution: input.mode === "dismiss" ? "dismissed" : "closed" },
    })
    if (res.count === 0) throw new NoOpenReportsError()
    await writeAudit(tx, {
      actorId: actor.id,
      action: input.mode === "dismiss" ? "report.dismiss" : "report.resolve",
      targetType: input.targetType,
      targetId: input.targetId,
      metadata: { reason: input.reason, resolvedReports: res.count, targetUserId: await authorIdOf(tx, input.targetType, input.targetId) },
      ip: input.ip,
    })
    return res.count
  })
  return { closed, tags: [] }
}
