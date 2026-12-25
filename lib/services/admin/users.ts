import "server-only"
import { assertCan, can, isAdmin, isSuspended, type AuthzUser, type Role } from "@/lib/authz"
import { REPORT_TARGET_LABEL, SUSPEND_DURATIONS, SUSPEND_DURATION_DAYS, type AdminReportTarget, type SuspendDuration } from "@/lib/admin-labels"
import { prisma } from "@/lib/db"
import { Prisma } from "@/lib/generated/prisma/client"
import { forgetProfileGate } from "@/lib/profile-gate"
import { accountSuspendedMail, modWarningMail, sendMailSafe } from "@/lib/mail"
import { runInBackground } from "@/lib/mail/background"
import { getEnv } from "@/lib/env"
import { assertAnotherAdmin, deleteAccount, lockActiveAdmins } from "@/lib/services/account"
import type { ModWarningPayload } from "@/lib/services/notifications"
import { userTag } from "@/lib/services/profile"
import { avatarUrl } from "@/lib/ui/avatar"
import { usernameMatches, type ContentMode } from "@/lib/validation/account"
import { type AuditListItem, listModerationHistory, writeAudit } from "./audit"
import { assertFreshCan, assertOneOf, CAMP_NAME_SELECT, campDisplayName } from "./shared"

/**
 * Kullanıcı yönetimi (aşama f, dilim 1). KVKK: e-posta YALNIZCA admin çıktısında bulunur (moderatör çıktısında anahtar hiç yok).
 * Eylemler servis içinde de `can()` ile denetlenir (moderatör yalnızca MEMBER'a uyarı/askı; rol ve silme yalnızca admin)
 * ve hedef satır kilitlenerek canlı rol/durumla yeniden kontrol edilir. Önbellek etiketleri dönüşte (`tags`).
 */

export class UserUnavailableError extends Error {}
export class ConfirmMismatchError extends Error {}

type Tx = Prisma.TransactionClient

export const USER_PAGE_SIZE = 50

const siteUrl = (path: string) => `${getEnv().NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "")}${path}`
const nameTag = (username: string) => `user:name:${username.toLowerCase()}`

// ---------------------------------------------------------------------------
// Okuma
// ---------------------------------------------------------------------------

export type SignInMethod = "GOOGLE" | "PASSWORD"

export type AdminUserRow = {
  id: string
  username: string
  displayName: string
  avatar: string | null
  role: Role
  /** DB durumu; askının süresi dolmuş olabilir: etkin askı için `suspended`. */
  status: "ACTIVE" | "SUSPENDED" | "DELETED"
  /** Etkin askı (SUSPENDED ve süre dolmamış). */
  suspended: boolean
  suspendedUntil: string | null
  createdAt: string
  /** Silinmemiş yorumlar / yayındaki forum iletileri. */
  reviewCount: number
  postCount: number
  /** Üyenin kendisi ve içerikleri hakkındaki AÇIK şikâyetler. */
  openReportCount: number
  /** YALNIZCA admin çıktısında bulunur (moderatörde anahtar yok). Silinmiş üyede yok. */
  email?: string
  /** Hesaba hangi yollarla girilebildiği; e-posta gibi YALNIZCA admin çıktısında. Google ile üye olup şifre belirlemeyende yalnızca Google. */
  signInMethods?: SignInMethod[]
}

export type UserListFilter = { q?: string; role?: Role; status?: "ACTIVE" | "SUSPENDED" | "DELETED"; page?: number }
export type UserListPage = { items: AdminUserRow[]; total: number; page: number; pageCount: number; pageSize: number }

const REPORT_MATCH = (uid: Prisma.Sql) => Prisma.sql`(
  (r."targetType" = 'USER' AND r."targetId" = ${uid})
  OR (r."targetType" = 'REVIEW' AND EXISTS (SELECT 1 FROM "Review" x WHERE x."id" = r."targetId" AND x."authorId" = ${uid}))
  OR (r."targetType" = 'REVIEW_REPLY' AND EXISTS (SELECT 1 FROM "ReviewReply" x WHERE x."id" = r."targetId" AND x."authorId" = ${uid}))
  OR (r."targetType" = 'FORUM_TOPIC' AND EXISTS (SELECT 1 FROM "ForumTopic" x WHERE x."id" = r."targetId" AND x."authorId" = ${uid}))
  OR (r."targetType" = 'FORUM_POST' AND EXISTS (SELECT 1 FROM "ForumPost" x WHERE x."id" = r."targetId" AND x."authorId" = ${uid}))
  OR (r."targetType" = 'PHOTO' AND EXISTS (SELECT 1 FROM "Photo" x WHERE x."id" = r."targetId" AND x."uploaderId" = ${uid}))
)`

const LIST_SELECT = {
  id: true,
  username: true,
  displayName: true,
  email: true,
  avatarKey: true,
  image: true,
  role: true,
  status: true,
  suspendedUntil: true,
  createdAt: true,
  passwordHash: true,
  accounts: { where: { provider: "google" }, select: { id: true }, take: 1 },
  _count: { select: { reviews: { where: { status: { not: "DELETED" } } }, forumPosts: { where: { status: "PUBLISHED" } } } },
} satisfies Prisma.UserSelect

type ListRow = Prisma.UserGetPayload<{ select: typeof LIST_SELECT }>

/** Şifre özeti dışarı çıkmaz; yalnızca varlığı kullanılır. */
function signInMethods(u: ListRow): SignInMethod[] {
  return [...(u.accounts.length > 0 ? (["GOOGLE"] as const) : []), ...(u.passwordHash ? (["PASSWORD"] as const) : [])]
}

function toRow(viewer: AuthzUser, u: ListRow, open: number): AdminUserRow {
  const gone = u.status === "DELETED"
  return {
    id: u.id,
    username: u.username,
    displayName: gone ? "Silinmiş üye" : u.displayName,
    avatar: gone ? null : avatarUrl(u),
    role: u.role,
    status: u.status,
    suspended: isSuspended(u),
    suspendedUntil: u.suspendedUntil?.toISOString() ?? null,
    createdAt: u.createdAt.toISOString(),
    reviewCount: u._count.reviews,
    postCount: u._count.forumPosts,
    openReportCount: open,
    // E-posta ve giriş yöntemi anahtarları moderatör çıktısında HİÇ bulunmaz.
    ...(isAdmin(viewer) && !gone ? { email: u.email, signInMethods: signInMethods(u) } : {}),
  }
}

async function openReportCounts(userIds: string[]): Promise<Map<string, number>> {
  if (userIds.length === 0) return new Map()
  const rows = await prisma.$queryRaw<{ userId: string; n: number }[]>`
    SELECT u."id" AS "userId", count(r."id")::int AS n
    FROM "User" u JOIN "Report" r ON r."status" = 'OPEN' AND ${REPORT_MATCH(Prisma.sql`u."id"`)}
    WHERE u."id" = ANY(${userIds}::text[]) GROUP BY u."id"`
  return new Map(rows.map((r) => [r.userId, r.n]))
}

/** Arama: kullanıcı adı, görünen ad; e-posta ile arama YALNIZCA admin. Yeni üye önce. */
export async function listUsers(viewer: AuthzUser, filter: UserListFilter = {}): Promise<UserListPage> {
  assertCan(viewer, "admin.access")
  if (filter.role !== undefined) assertOneOf(filter.role, ["MEMBER", "MODERATOR", "ADMIN"] as const)
  if (filter.status !== undefined) assertOneOf(filter.status, ["ACTIVE", "SUSPENDED", "DELETED"] as const)
  const and: Prisma.UserWhereInput[] = []
  const q = filter.q?.trim().replace(/^@/, "")
  if (q) {
    const or: Prisma.UserWhereInput[] = [{ username: { contains: q, mode: "insensitive" } }, { displayName: { contains: q, mode: "insensitive" } }]
    if (isAdmin(viewer)) or.push({ email: { contains: q, mode: "insensitive" } })
    and.push({ OR: or })
  }
  if (filter.role) and.push({ role: filter.role })
  if (filter.status) and.push({ status: filter.status })
  const where: Prisma.UserWhereInput = and.length ? { AND: and } : {}
  const total = await prisma.user.count({ where })
  const pageCount = Math.max(Math.ceil(total / USER_PAGE_SIZE), 1)
  const page = Math.min(Math.max(Math.trunc(filter.page ?? 1) || 1, 1), pageCount)
  const rows = await prisma.user.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * USER_PAGE_SIZE, take: USER_PAGE_SIZE, select: LIST_SELECT })
  const open = await openReportCounts(rows.map((r) => r.id))
  return { items: rows.map((r) => toRow(viewer, r, open.get(r.id) ?? 0)), total, page, pageCount, pageSize: USER_PAGE_SIZE }
}

export type AdminUserDetail = AdminUserRow & {
  bio: string
  emailVerified: boolean
  approvedPostCount: number
  recentReviews: { id: string; campsiteName: string; status: string; excerpt: string; createdAt: string; href: string }[]
  recentPosts: { id: string; topicTitle: string; status: string; isFirstPost: boolean; excerpt: string; createdAt: string; href: string }[]
  /** Üye ve içerikleri hakkındaki şikâyetler (en yeni 30). Şikâyet eden verilmez. */
  reports: { id: string; targetType: AdminReportTarget; targetLabel: string; targetId: string; reason: string; status: string; createdAt: string }[]
  /** Bu üyeyi hedefleyen/ilgilendiren denetim kayıtları (moderatör de görür). */
  history: AuditListItem[]
  /** Bu görüntüleyen için eylem düğmeleri. */
  abilities: { warn: boolean; suspend: boolean; unsuspend: boolean; assignRole: boolean; delete: boolean }
}

function brief(s: string, max = 160): string {
  const t = s.replace(/\s+/g, " ").trim()
  return t.length > max ? `${t.slice(0, max).trimEnd()}…` : t
}

export async function getUserDetail(viewer: AuthzUser, userId: string): Promise<AdminUserDetail | null> {
  assertCan(viewer, "admin.access")
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { ...LIST_SELECT, bio: true, emailVerified: true, approvedPostCount: true } })
  if (!u) return null
  const [open, reviews, posts, reports, history] = await Promise.all([
    openReportCounts([u.id]),
    prisma.review.findMany({ where: { authorId: u.id }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, body: true, status: true, createdAt: true, campsite: { select: { slug: true, ...CAMP_NAME_SELECT } } } }),
    prisma.forumPost.findMany({
      where: { authorId: u.id },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, body: true, status: true, isFirstPost: true, createdAt: true, topic: { select: { title: true, slug: true, category: { select: { slug: true } } } } },
    }),
    prisma.$queryRaw<{ id: string; targetType: AdminReportTarget; targetId: string; reason: string; status: string; createdAt: Date }[]>`
      SELECT r."id", r."targetType"::text AS "targetType", r."targetId", r."reason"::text AS reason, r."status"::text AS status, r."createdAt"
      FROM "Report" r WHERE ${REPORT_MATCH(Prisma.sql`${u.id}`)} ORDER BY r."createdAt" DESC LIMIT 30`,
    listModerationHistory(viewer, u.id),
  ])
  const row = toRow(viewer, u, open.get(u.id) ?? 0)
  const live = u.status !== "DELETED"
  const targetUser = { id: u.id, role: u.role }
  return {
    ...row,
    bio: live ? u.bio : "",
    emailVerified: !!u.emailVerified,
    approvedPostCount: u.approvedPostCount,
    recentReviews: reviews.map((r) => ({ id: r.id, campsiteName: campDisplayName(r.campsite), status: r.status, excerpt: brief(r.body) || "Yalnızca puan verdi.", createdAt: r.createdAt.toISOString(), href: `/kamp/${r.campsite.slug}#y-${r.id}` })),
    recentPosts: posts.map((p) => ({
      id: p.id,
      topicTitle: p.topic.title,
      status: p.status,
      isFirstPost: p.isFirstPost,
      excerpt: brief(p.body),
      createdAt: p.createdAt.toISOString(),
      href: `/forum/${p.topic.category.slug}/${p.topic.slug}#g-${p.id}`,
    })),
    reports: reports.map((r) => ({ id: r.id, targetType: r.targetType, targetLabel: REPORT_TARGET_LABEL[r.targetType] ?? r.targetType, targetId: r.targetId, reason: r.reason, status: r.status, createdAt: r.createdAt.toISOString() })),
    history,
    abilities: {
      warn: live && can(viewer, "user.warn", { targetUser }),
      suspend: live && can(viewer, "user.suspend", { targetUser }),
      unsuspend: live && u.status === "SUSPENDED" && can(viewer, "user.suspend", { targetUser }),
      assignRole: live && can(viewer, "role.assign", { targetUser }),
      delete: live && can(viewer, "user.delete", { targetUser }),
    },
  }
}

// ---------------------------------------------------------------------------
// Yazma
// ---------------------------------------------------------------------------

type Target = { id: string; role: Role; status: "ACTIVE" | "SUSPENDED" | "DELETED"; username: string; email: string }

/**
 * Hedef satırı kilitler. KİLİT SIRASI: önce tüm aktif yöneticiler (hedef yönetici olabiliyorsa ya da `adminsFirst`), sonra
 * hedef (bkz. `lockActiveAdmins`, deleteAccount ile aynı kural: deadlock yok).
 */
async function lockTarget(tx: Tx, userId: string, adminsFirst = false): Promise<{ target: Target; admins: string[] | null }> {
  const peek = await tx.user.findUnique({ where: { id: userId }, select: { role: true } })
  const admins = adminsFirst || peek?.role === "ADMIN" ? await lockActiveAdmins(tx) : null
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`
  const t = await tx.user.findUnique({ where: { id: userId }, select: { id: true, role: true, status: true, username: true, email: true } })
  if (!t || t.status === "DELETED") throw new UserUnavailableError()
  return { target: t, admins }
}

export type UserActionResult = { tags: string[] }

export async function warnUser(actor: AuthzUser, input: { userId: string; message: string; ip?: string | null }): Promise<UserActionResult> {
  const t = await prisma.$transaction(async (tx) => {
    const { target } = await lockTarget(tx, input.userId)
    await assertFreshCan(tx, actor, "user.warn", { targetUser: { id: target.id, role: target.role } })
    const payload: ModWarningPayload = { message: input.message }
    await tx.notification.create({ data: { userId: target.id, type: "MOD_WARNING", payload: payload as unknown as Prisma.InputJsonObject } })
    // İçerik metni denetim kaydına yazılmaz; yalnızca uzunluk.
    await writeAudit(tx, { actorId: actor.id, action: "user.warn", targetType: "USER", targetId: target.id, metadata: { targetUserId: target.id, messageLength: input.message.length }, ip: input.ip })
    return target
  })
  // Hizmet iletisi: bildirim tercihinden bağımsız; hata uyarıyı geri almaz.
  runInBackground("mod-warning-mail", () => sendMailSafe(t.email, modWarningMail({ username: t.username, message: input.message, guidelinesUrl: siteUrl("/yasal/kullanim-sartlari") }), "mod-warning"))
  return { tags: [userTag(t.id)] }
}

export async function suspendUser(actor: AuthzUser, input: { userId: string; duration: SuspendDuration; reason: string; ip?: string | null }): Promise<UserActionResult & { until: string | null }> {
  assertOneOf(input.duration, SUSPEND_DURATIONS)
  const days = SUSPEND_DURATION_DAYS[input.duration]
  const until = days ? new Date(Date.now() + days * 86_400_000) : null
  const t = await prisma.$transaction(async (tx) => {
    const { target, admins } = await lockTarget(tx, input.userId)
    await assertFreshCan(tx, actor, "user.suspend", { targetUser: { id: target.id, role: target.role } })
    // Yönetici askıya alınırsa en az bir başka AKTİF yönetici kalmalı (karşılıklı askıda yönetimsiz kalma).
    if (target.role === "ADMIN" && target.status === "ACTIVE" && admins) assertAnotherAdmin(admins, target.id)
    await tx.user.update({ where: { id: target.id }, data: { status: "SUSPENDED", suspendedUntil: until } })
    // sessionsValidAfter DEĞİŞMEZ: oturum kalır, yalnızca yazma kapanır (JWT ≤5 dk içinde durumu alır).
    await writeAudit(tx, {
      actorId: actor.id,
      action: "user.suspend",
      targetType: "USER",
      targetId: target.id,
      metadata: { targetUserId: target.id, duration: input.duration, until: until?.toISOString() ?? null, reason: input.reason },
      ip: input.ip,
    })
    return target
  })
  forgetProfileGate(t.username)
  runInBackground("account-suspended-mail", () => sendMailSafe(t.email, accountSuspendedMail({ username: t.username, until, reason: input.reason }), "account-suspended"))
  return { tags: [userTag(t.id), nameTag(t.username)], until: until?.toISOString() ?? null }
}

export async function unsuspendUser(actor: AuthzUser, input: { userId: string; ip?: string | null }): Promise<UserActionResult> {
  const t = await prisma.$transaction(async (tx) => {
    const { target } = await lockTarget(tx, input.userId)
    await assertFreshCan(tx, actor, "user.suspend", { targetUser: { id: target.id, role: target.role } })
    if (target.status !== "SUSPENDED") throw new UserUnavailableError()
    await tx.user.update({ where: { id: target.id }, data: { status: "ACTIVE", suspendedUntil: null } })
    await writeAudit(tx, { actorId: actor.id, action: "user.unsuspend", targetType: "USER", targetId: target.id, metadata: { targetUserId: target.id }, ip: input.ip })
    return target
  })
  forgetProfileGate(t.username)
  return { tags: [userTag(t.id), nameTag(t.username)] }
}

export async function setUserRole(actor: AuthzUser, input: { userId: string; role: Role; ip?: string | null }): Promise<UserActionResult & { changed: boolean }> {
  assertOneOf(input.role, ["MEMBER", "MODERATOR", "ADMIN"] as const)
  return prisma.$transaction(async (tx) => {
    const { target, admins } = await lockTarget(tx, input.userId, true) // önce yöneticiler (sıralı), sonra hedef: çıkmazı önler
    await assertFreshCan(tx, actor, "role.assign", { targetUser: { id: target.id, role: target.role } })
    if (target.role === input.role) return { tags: [], changed: false }
    if (target.role === "ADMIN" && target.status === "ACTIVE") assertAnotherAdmin(admins!, target.id)
    await tx.user.update({ where: { id: target.id }, data: { role: input.role } })
    await writeAudit(tx, { actorId: actor.id, action: "user.role", targetType: "USER", targetId: target.id, metadata: { targetUserId: target.id, from: target.role, to: input.role }, ip: input.ip })
    return { tags: [userTag(target.id)], changed: true }
  })
}

/**
 * Hesabı sil (yalnızca admin): `deleteAccount` yeniden kullanılır (içerik anonimleştir/sil, depo temizliği, e-posta),
 * denetim kaydı `user.delete` aktör yönetici olarak yazılır. Onay: kullanıcı adı. Hedef admin ise son-admin koruması orada.
 */
export async function deleteUserAsAdmin(
  actor: AuthzUser,
  input: { userId: string; confirmUsername: string; contentMode: ContentMode; ip?: string | null },
): Promise<UserActionResult & { username: string }> {
  const target = await prisma.user.findUnique({ where: { id: input.userId }, select: { id: true, role: true, status: true, username: true } })
  if (!target || target.status === "DELETED") throw new UserUnavailableError()
  assertCan(actor, "user.delete", { targetUser: { id: target.id, role: target.role } })
  if (!usernameMatches(input.confirmUsername, target.username)) throw new ConfirmMismatchError()
  const res = await deleteAccount({ userId: target.id, contentMode: input.contentMode, admin: { actor, ip: input.ip } })
  return { tags: res.tags, username: res.username }
}
