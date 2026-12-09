/** Entegrasyon testi: dev DB + MinIO gerekir. E-posta gönderimi sahte (Mailpit'e gitmez). */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

const sent: { to: string; subject: string; text: string; html: string }[] = []
vi.mock("@/lib/mail", async (orig) => {
  const actual = await orig<typeof import("@/lib/mail")>()
  return {
    ...actual,
    sendMailSafe: async (to: string, content: { subject: string; text: string; html: string }) => {
      sent.push({ to, subject: content.subject, text: content.text, html: content.html })
      return true
    },
  }
})

import { hashPassword, verifyPassword } from "@/lib/auth/password"
import { prisma } from "@/lib/db"
import { putObject } from "@/lib/storage/s3"
import { publicUrl } from "@/lib/storage/url"
import {
  AccountUnavailableError,
  changePassword,
  deleteAccount,
  exportFilename,
  exportUserData,
  requestSetPassword,
} from "./account"
import { campsiteTag } from "./campsites"
import { loadTopicPage, recomputeTopic, setLike } from "./forum"
import { loadPublicProfile, userTag } from "./profile"
import { setStayed } from "./camp-status"
import { recomputeCampsiteStats } from "./reviews"

const run = Date.now().toString(36)
const PASSWORD = "Eski-Parola-2026!"
const NEW_PASSWORD = "Yeni-Parola-2026!!"
const userIds: string[] = []
const campIds: string[] = []
const tokensSeen = { access: `acc-${run}`, refresh: `ref-${run}`, idt: `idt-${run}`, session: `sess-${run}` }
const exists = async (key: string) => (await fetch(publicUrl(key), { method: "HEAD" })).ok
const mailTo = (to: string) => sent.filter((m) => m.to === to)

async function mkUser(key: string, data: Record<string, unknown> = {}) {
  const u = await prisma.user.create({
    data: { email: `acct-${run}-${key}@test.local`, username: `ac${run}${key}`.slice(0, 20), displayName: `Kişi ${key}`, emailVerified: new Date(), ...data },
  })
  userIds.push(u.id)
  return u
}

type World = Awaited<ReturnType<typeof seedWorld>>

/** Bir "dünya": konu (S), başkaları (O), iki kamp, yorumlar, fotoğraflar, forum, beğeniler, bildirimler. */
async function seedWorld(key: string) {
  const S = await mkUser(`${key}s`, { passwordHash: await hashPassword(PASSWORD), bio: "Merhaba, ben S.", equipment: ["TENT", "CAR"], image: "https://lh3.googleusercontent.com/a/x" })
  const O = await mkUser(`${key}o`, { bio: "Ben O." })
  const avatarKey = `avatars/${S.id}/test-${run}.webp`
  await putObject(avatarKey, Buffer.from("avatar"), "image/webp")
  await prisma.user.update({ where: { id: S.id }, data: { avatarKey } })

  await prisma.account.create({
    data: { userId: S.id, type: "oidc", provider: "google", providerAccountId: `g-${run}-${key}`, access_token: tokensSeen.access, refresh_token: tokensSeen.refresh, id_token: tokensSeen.idt },
  })
  await prisma.session.create({ data: { userId: S.id, sessionToken: `${tokensSeen.session}-${key}`, expires: new Date(Date.now() + 86400_000) } })
  await prisma.emailToken.create({ data: { userId: S.id, type: "RESET_PASSWORD", tokenHash: `hash-${run}-${key}`, expiresAt: new Date(Date.now() + 3600_000) } })
  await prisma.consentRecord.createMany({ data: [{ userId: S.id, type: "KVKK_AYDINLATMA", version: "2026-01", ip: "1.2.3.4" }, { userId: S.id, type: "PAZARLAMA", version: "2026-01" }] })

  const camps: string[] = []
  for (const i of [1, 2]) {
    const c = await prisma.campsite.create({ data: { slug: `acct-${run}-${key}-c${i}`, name: `Kamp ${key}${i}`, kind: "CAMP_SITE", status: "PUBLISHED", source: "USER", fee: "FREE" } })
    camps.push(c.id)
    campIds.push(c.id)
  }
  const [c1, c2] = camps
  const rv = (campsiteId: string, authorId: string, overall: number, extra: Record<string, unknown> = {}) =>
    prisma.review.create({ data: { campsiteId, authorId, overall, body: `Yorum ${overall} ${authorId}`, visitedOn: new Date("2026-07-01"), stayType: "TENT", ...extra } })
  const rS1 = await rv(c1, S.id, 5, { cleanliness: 4 })
  const rO1 = await rv(c1, O.id, 3, { cleanliness: 2 })
  const rS2 = await rv(c2, S.id, 4)
  await prisma.reviewRevision.create({ data: { reviewId: rS1.id, overall: 4, body: "eski sürüm", visitedOn: new Date("2026-07-01"), stayType: "TENT" } })
  await prisma.reviewReply.create({ data: { reviewId: rS1.id, authorId: O.id, body: "O'nun S'nin yorumuna yanıtı (başkasının verisi)" } })
  const replyS = await prisma.reviewReply.create({ data: { reviewId: rO1.id, authorId: S.id, body: "S'nin yanıtı" } })
  await prisma.$transaction(async (tx) => {
    for (const c of camps) await recomputeCampsiteStats(tx, c)
  })
  // faydalı oyları
  for (const [voter, review] of [[S.id, rO1.id], [O.id, rS1.id]] as const) {
    await prisma.reviewHelpfulVote.create({ data: { reviewId: review, userId: voter } })
    await prisma.review.update({ where: { id: review }, data: { helpfulCount: 1 } })
  }
  // kamp yaptım + favori
  await setStayed(S.id, c1, true)
  await setStayed(O.id, c1, true)
  await setStayed(S.id, c2, true)
  await prisma.favorite.create({ data: { userId: S.id, campsiteId: c1, list: "FAVORITE" } })

  // fotoğraflar (gerçek depo nesneleri)
  const mkPhoto = async (uploaderId: string, campsiteId: string, n: string, status: "PUBLISHED" | "PENDING" = "PUBLISHED") => {
    const keys = ["320", "800", "1600"].map((w) => `acct-test/${run}/${key}-${n}-${w}.webp`)
    for (const k of keys) await putObject(k, Buffer.from("img"), "image/webp")
    const p = await prisma.photo.create({
      data: { uploaderId, campsiteId, storageKey: keys[2], width: 10, height: 10, variants: { "320": keys[0], "800": keys[1], "1600": keys[2] }, status },
    })
    return { id: p.id, keys }
  }
  const pS1 = await mkPhoto(S.id, c1, "s1")
  const pS1b = await mkPhoto(S.id, c1, "s1b", "PENDING")
  const pO1 = await mkPhoto(O.id, c1, "o1")
  const pS2 = await mkPhoto(S.id, c2, "s2")
  await prisma.campsite.update({ where: { id: c1 }, data: { photoCount: 2 } })
  await prisma.campsite.update({ where: { id: c2 }, data: { photoCount: 1, coverPhotoId: pS2.id } })

  // forum
  const cat = await prisma.forumCategory.findFirstOrThrow({ select: { id: true, slug: true } })
  const topics: { id: string; slug: string }[] = []
  const mkTopic = async (author: string, slug: string) => {
    const t = await prisma.forumTopic.create({ data: { categoryId: cat.id, authorId: author, title: `Konu ${slug}`, slug: `acct-${run}-${key}-${slug}` } })
    topics.push({ id: t.id, slug: t.slug })
    return t.id
  }
  const mkPost = (topicId: string, authorId: string, body: string, isFirstPost = false) =>
    prisma.forumPost.create({ data: { topicId, authorId, body, isFirstPost } })
  const T1 = await mkTopic(S.id, "t1") // S açar, O yanıtlar, S yine yazar
  const t1p1 = await mkPost(T1, S.id, "T1 açılış", true)
  const t1p2 = await mkPost(T1, O.id, "O'dan yanıt")
  const t1p3 = await mkPost(T1, S.id, "S ikinci")
  const T2 = await mkTopic(S.id, "t2") // yalnız S
  const t2p1 = await mkPost(T2, S.id, "T2 açılış", true)
  const t2p2 = await mkPost(T2, S.id, "T2 yanıt")
  const T3 = await mkTopic(O.id, "t3") // O açar; S yanıtlar
  const t3p1 = await mkPost(T3, O.id, "T3 açılış", true)
  const t3p2 = await mkPost(T3, S.id, "S'nin T3 yanıtı")
  const t3p3 = await mkPost(T3, O.id, "O T3 ikinci")
  await prisma.topicSubscription.createMany({ data: [{ topicId: T1, userId: S.id }, { topicId: T3, userId: S.id }] })
  await prisma.$transaction(async (tx) => {
    for (const t of [T1, T2, T3]) await recomputeTopic(tx, t)
  })
  await setLike(S.id, { id: t3p1.id, authorId: O.id }, true)
  await setLike(O.id, { id: t3p2.id, authorId: S.id }, true)
  await setLike(O.id, { id: t1p1.id, authorId: S.id }, true)

  // bildirimler ve rozet, şikâyet
  await prisma.notification.create({ data: { userId: S.id, type: "TOPIC_REPLY", payload: { topicId: T1, postId: t1p2.id, fromUserId: O.id, slug: "x" } } })
  await prisma.notification.create({ data: { userId: O.id, type: "REVIEW_REPLY", payload: { reviewId: rO1.id, replyId: replyS.id, fromUserId: S.id, slug: "y" } } })
  const badge = await prisma.badge.upsert({ where: { code: "FIRST_REVIEW" }, create: { code: "FIRST_REVIEW", name: "İlk yorum", description: "d", icon: "message-square" }, update: {} })
  await prisma.userBadge.upsert({ where: { userId_badgeId: { userId: S.id, badgeId: badge.id } }, create: { userId: S.id, badgeId: badge.id }, update: {} })
  await prisma.report.create({ data: { reporterId: S.id, targetType: "FORUM_POST", targetId: t3p3.id, reason: "SPAM", note: "kendi şikâyet notum" } })

  return { S, O, c1, c2, rS1, rO1, rS2, T1, T2, T3, t1p1, t1p2, t1p3, t2p1, t2p2, t3p1, t3p2, t3p3, photos: { pS1, pS1b, pO1, pS2 }, avatarKey, cat, topics, camps }
}

afterAll(async () => {
  await prisma.photo.deleteMany({ where: { uploaderId: { in: userIds } } })
  await prisma.report.deleteMany({ where: { reporterId: { in: userIds } } })
  await prisma.reviewReply.deleteMany({ where: { authorId: { in: userIds } } })
  await prisma.review.deleteMany({ where: { authorId: { in: userIds } } })
  await prisma.forumTopic.deleteMany({ where: { authorId: { in: userIds } } })
  await prisma.campsite.deleteMany({ where: { id: { in: campIds } } })
  await prisma.auditLog.deleteMany({ where: { targetId: { in: userIds } } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
  await prisma.$disconnect()
})

// ---------------------------------------------------------------------------

describe("exportUserData: kendi verisi, sızıntı yok", () => {
  let w: World
  let json = ""
  let data: NonNullable<Awaited<ReturnType<typeof exportUserData>>>
  beforeAll(async () => {
    w = await seedWorld("x")
    data = (await exportUserData(w.S.id))!
    json = JSON.stringify(data)
  })

  it("profil (e-posta dahil), tercihler, rızalar, içerikler dışa aktarılır", () => {
    expect(data.profile).toMatchObject({ id: w.S.id, email: w.S.email, username: w.S.username, bio: "Merhaba, ben S.", equipment: ["TENT", "CAR"], hasPassword: true, linkedSignInProviders: ["google"] })
    expect(data.profile.avatarUrl).toBe(publicUrl(w.avatarKey))
    expect(data.notificationPreferences).toEqual({ forumReplyInApp: true, forumReplyEmail: true, reviewReplyInApp: true, reviewReplyEmail: true })
    expect(data.consents.map((c) => c.type).sort()).toEqual(["KVKK_AYDINLATMA", "PAZARLAMA"])
    expect(data.reviews).toHaveLength(2)
    const r1 = data.reviews.find((r) => r.id === w.rS1.id)!
    expect(r1).toMatchObject({ overall: 5, cleanliness: 4, visitedOn: "2026-07-01", campsite: { name: "Kamp x1" } })
    expect(r1.previousVersions).toHaveLength(1)
    expect(data.reviewReplies).toHaveLength(1)
    expect(data.forumTopics).toHaveLength(2)
    expect(data.forumPosts.map((p) => p.body).sort()).toEqual(["S ikinci", "S'nin T3 yanıtı", "T1 açılış", "T2 açılış", "T2 yanıt"].sort())
    expect(data.followedTopics).toHaveLength(2)
    expect(data.favorites).toHaveLength(1)
    expect(data.stays).toHaveLength(2)
    expect(data.photos).toHaveLength(3)
    expect(data.photos[0].url).toMatch(/^http/)
    expect(data.notifications).toHaveLength(1)
    expect(data.notifications[0].references).toMatchObject({ topicId: w.T1, postId: w.t1p2.id })
    expect(data.badges.map((b) => b.code).sort()).toEqual(["FIRST_REVIEW", "FIRST_STAY"])
    expect(data.reportsMade).toHaveLength(1)
    expect(data.helpfulVotesGiven).toHaveLength(1)
    expect(data.forumLikesGiven).toHaveLength(1)
  })

  it("şifre özeti, oturum ve jeton bilgileri YOK", () => {
    const hash = w.S.passwordHash!
    expect(json).not.toContain(hash)
    expect(json).not.toContain(hash.slice(0, 20))
    for (const k of ["passwordHash", "tokenHash", "sessionToken", "access_token", "refresh_token", "id_token", "pendingPasswordHash", "sessionsValidAfter"]) {
      expect(json).not.toContain(`"${k}"`)
    }
    for (const v of Object.values(tokensSeen)) expect(json).not.toContain(v)
    expect(json).not.toContain(`hash-${run}-x`)
  })

  it("başka üyelerin kişisel verisi YOK (e-posta, kullanıcı adı, kimlik, bildirimdeki fromUserId, yanıtları)", () => {
    expect(json).not.toContain(w.O.email)
    expect(json).not.toContain(w.O.username)
    expect(json).not.toContain(w.O.id) // fromUserId vb. dahil hiçbir yerde
    expect(json).not.toContain("fromUserId")
    expect(json).not.toContain("Ben O.") // başkasının biyografisi
    expect(json).not.toContain("O'nun S'nin yorumuna yanıtı") // yorumuma başkasının yazdığı yanıt
    expect(json).not.toContain("O'dan yanıt") // başkasının forum iletisi
    expect(json).not.toContain("Yorum 3") // O'nun yorumu
    expect(json).not.toContain(`${w.O.id}`)
  })

  it("başka kullanıcının verisini dışa aktarmak istenen kimlikle olur (kimlik hep parametre; yok -> null)", async () => {
    const other = (await exportUserData(w.O.id))!
    expect(JSON.stringify(other)).not.toContain(w.S.email)
    expect(JSON.stringify(other)).not.toContain(w.S.id)
    expect(await exportUserData("yok-boyle-biri")).toBeNull()
  })

  it("dosya adı campinly-verilerim-<tarih>.json", () => {
    expect(exportFilename(new Date("2026-12-09T10:00:00Z"))).toBe("campinly-verilerim-2026-12-09.json")
  })
})

// ---------------------------------------------------------------------------

type Counts = { camp: { id: string; ratingAvg: number; ratingCount: number; reviewCount: number; stayCount: number; photoCount: number }[]; topics: { id: string; postCount: number }[] }

/** Sayaçların kaynak veriyle tutarlılığı (yayındaki yorum, kamp yaptım, yayındaki foto, yayındaki ileti, beğeni). */
async function expectConsistent(w: World) {
  for (const id of w.camps) {
    const c = await prisma.campsite.findUniqueOrThrow({ where: { id } })
    const reviews = await prisma.review.findMany({ where: { campsiteId: id, status: "PUBLISHED" }, select: { overall: true } })
    const avg = reviews.length ? Math.round((reviews.reduce((a, r) => a + r.overall, 0) / reviews.length) * 100) / 100 : 0
    expect({ id, ratingCount: c.ratingCount, reviewCount: c.reviewCount, ratingAvg: c.ratingAvg }).toEqual({ id, ratingCount: reviews.length, reviewCount: reviews.length, ratingAvg: avg })
    expect(c.stayCount).toBe(await prisma.campsiteStay.count({ where: { campsiteId: id } }))
    expect(c.photoCount).toBe(await prisma.photo.count({ where: { campsiteId: id, status: "PUBLISHED" } }))
    if (c.coverPhotoId) expect(await prisma.photo.count({ where: { id: c.coverPhotoId } })).toBe(1)
  }
  for (const t of w.topics) {
    const row = await prisma.forumTopic.findUniqueOrThrow({ where: { id: t.id } })
    expect({ id: t.id, postCount: row.postCount }).toEqual({ id: t.id, postCount: await prisma.forumPost.count({ where: { topicId: t.id, status: "PUBLISHED" } }) })
  }
  for (const p of await prisma.forumPost.findMany({ where: { topicId: { in: w.topics.map((t) => t.id) } }, select: { id: true, likeCount: true } })) {
    expect({ id: p.id, likeCount: p.likeCount }).toEqual({ id: p.id, likeCount: await prisma.forumPostLike.count({ where: { postId: p.id } }) })
  }
  for (const r of await prisma.review.findMany({ where: { campsiteId: { in: w.camps } }, select: { id: true, helpfulCount: true } })) {
    expect({ id: r.id, helpful: r.helpfulCount }).toEqual({ id: r.id, helpful: await prisma.reviewHelpfulVote.count({ where: { reviewId: r.id } }) })
  }
}
void (null as unknown as Counts)

async function expectPersonalDataGone(w: World) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: w.S.id } })
  expect(u).toMatchObject({ status: "DELETED", displayName: "Silinmiş üye", bio: "", equipment: [], image: null, avatarKey: null, passwordHash: null, emailVerified: null })
  expect(u.email).toBe(`deleted+${w.S.id}@campinly.invalid`)
  expect(u.username).toBe(`silinmis-${w.S.id.slice(-8)}`)
  expect(u.deletedAt).not.toBeNull()
  expect(u.sessionsValidAfter).not.toBeNull()
  const id = w.S.id
  expect(await prisma.account.count({ where: { userId: id } })).toBe(0)
  expect(await prisma.session.count({ where: { userId: id } })).toBe(0)
  expect(await prisma.emailToken.count({ where: { userId: id } })).toBe(0)
  expect(await prisma.favorite.count({ where: { userId: id } })).toBe(0)
  expect(await prisma.campsiteStay.count({ where: { userId: id } })).toBe(0)
  expect(await prisma.notification.count({ where: { userId: id } })).toBe(0)
  expect(await prisma.userBadge.count({ where: { userId: id } })).toBe(0)
  expect(await prisma.topicSubscription.count({ where: { userId: id } })).toBe(0)
  expect(await prisma.forumPostLike.count({ where: { userId: id } })).toBe(0)
  expect(await prisma.reviewHelpfulVote.count({ where: { userId: id } })).toBe(0)
  expect(await prisma.photo.count({ where: { uploaderId: id } })).toBe(0)
  const consents = await prisma.consentRecord.findMany({ where: { userId: id } })
  expect(consents).toHaveLength(2)
  expect(consents.every((c) => c.revokedAt !== null)).toBe(true)
  // depo
  expect(await exists(w.avatarKey)).toBe(false)
  for (const p of [w.photos.pS1, w.photos.pS1b, w.photos.pS2]) for (const k of p.keys) expect(await exists(k)).toBe(false)
  // başkasının fotoğrafına dokunulmaz
  for (const k of w.photos.pO1.keys) expect(await exists(k)).toBe(true)
  expect(await prisma.photo.count({ where: { id: w.photos.pO1.id } })).toBe(1)
  // başkasının verisi
  const o = await prisma.user.findUniqueOrThrow({ where: { id: w.O.id } })
  expect(o).toMatchObject({ status: "ACTIVE", bio: "Ben O." })
  // denetim kaydı: e-posta yok
  const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: "user.self_delete", targetId: id } })
  expect(audit.actorId).toBe(id)
  expect(JSON.stringify(audit)).not.toContain("@")
  // rıza kaydındaki ve kullanıcı satırındaki eski e-posta kalmadı
  expect(await prisma.user.count({ where: { email: w.S.email } })).toBe(0)
}

describe("deleteAccount: anonimleştir (varsayılan)", () => {
  let w: World
  let res: Awaited<ReturnType<typeof deleteAccount>>
  beforeAll(async () => {
    w = await seedWorld("a")
    await expectConsistent(w) // başlangıç tutarlı mı
    res = await deleteAccount({ userId: w.S.id, contentMode: "anonymize" })
  })

  it("kişisel veriler silinir, hesap DELETED, depo temizlenir, rızalar iptal, audit kaydı", async () => {
    await expectPersonalDataGone(w)
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: "user.self_delete", targetId: w.S.id } })
    expect(audit.metadata).toMatchObject({ contentMode: "anonymize", counts: { photos: 3 } })
  })

  it("yorumlar ve iletiler yayında kalır; puan ortalaması ve forum sayaçları aynı", async () => {
    expect(await prisma.review.count({ where: { authorId: w.S.id, status: "PUBLISHED" } })).toBe(2)
    const c1 = await prisma.campsite.findUniqueOrThrow({ where: { id: w.c1 } })
    expect(c1).toMatchObject({ ratingAvg: 4, ratingCount: 2, stayCount: 1, photoCount: 1 })
    const c2 = await prisma.campsite.findUniqueOrThrow({ where: { id: w.c2 } })
    expect(c2).toMatchObject({ ratingAvg: 4, ratingCount: 1, stayCount: 0, photoCount: 0, coverPhotoId: null })
    expect(await prisma.forumPost.count({ where: { authorId: w.S.id, status: "PUBLISHED" } })).toBe(5)
    expect((await prisma.forumTopic.findUniqueOrThrow({ where: { id: w.T1 } })).postCount).toBe(3)
    // başkasının iletisinden S'nin beğenisi düştü
    expect((await prisma.forumPost.findUniqueOrThrow({ where: { id: w.t3p1.id } })).likeCount).toBe(0)
    expect((await prisma.review.findUniqueOrThrow({ where: { id: w.rO1.id } })).helpfulCount).toBe(0)
    // başkasının S'ye verdiği beğeni durur
    expect((await prisma.forumPost.findUniqueOrThrow({ where: { id: w.t1p1.id } })).likeCount).toBe(1)
    await expectConsistent(w)
  })

  it("konu sayfasında yazar 'Silinmiş üye', kullanıcı adı sızmaz; profil bulunamaz", async () => {
    const page = (await loadTopicPage(w.cat.slug, `acct-${run}-a-t1`, 1))!
    expect(page.posts.map((p) => p.author.displayName)).toEqual(["Silinmiş üye", "Kişi ao", "Silinmiş üye"])
    expect(JSON.stringify(page)).not.toContain(w.S.username)
    expect(await loadPublicProfile(w.S.username)).toBeNull()
  })

  it("önbellek etiketleri: kullanıcı, eski ad, kamplar ve konular; bildirim e-postası eski adrese", async () => {
    expect(res.tags).toEqual(expect.arrayContaining([userTag(w.S.id), `user:name:${w.S.username}`, campsiteTag(`acct-${run}-a-c1`), campsiteTag(`acct-${run}-a-c2`), `forum:topic:${w.T1}`, `forum:topic:${w.T3}`, "forum:index"]))
    expect(res.username).toBe(w.S.username)
    await vi.waitFor(() => expect(mailTo(w.S.email)).toHaveLength(1))
    expect(mailTo(w.S.email)[0].text).toContain("Silinmiş üye")
  })

  it("ikinci silme denemesi reddedilir", async () => {
    await expect(deleteAccount({ userId: w.S.id, contentMode: "anonymize" })).rejects.toThrow(AccountUnavailableError)
  })
})

describe("deleteAccount: içerikleri de sil", () => {
  let w: World
  beforeAll(async () => {
    w = await seedWorld("d")
    await deleteAccount({ userId: w.S.id, contentMode: "delete" })
  })

  it("kişisel veriler silinir", async () => {
    await expectPersonalDataGone(w)
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: "user.self_delete", targetId: w.S.id } })
    expect(audit.metadata).toMatchObject({ contentMode: "delete", counts: { reviews: 2, replies: 1 } })
  })

  it("yorumlar DELETED; kamp puan ortalamaları yeniden hesaplanır", async () => {
    expect(await prisma.review.count({ where: { authorId: w.S.id, status: { not: "DELETED" } } })).toBe(0)
    const c1 = await prisma.campsite.findUniqueOrThrow({ where: { id: w.c1 } })
    expect(c1).toMatchObject({ ratingAvg: 3, ratingCount: 1, reviewCount: 1, stayCount: 1, photoCount: 1 })
    expect(c1.subRatingAvgs).toMatchObject({ cleanliness: 2 })
    const c2 = await prisma.campsite.findUniqueOrThrow({ where: { id: w.c2 } })
    expect(c2).toMatchObject({ ratingAvg: 0, ratingCount: 0, reviewCount: 0, stayCount: 0, photoCount: 0, coverPhotoId: null })
    expect(c2.subRatingAvgs).toBeNull()
    expect((await prisma.reviewReply.findFirstOrThrow({ where: { authorId: w.S.id } })).status).toBe("DELETED")
    // başkasının yorumu etkilenmez
    expect((await prisma.review.findUniqueOrThrow({ where: { id: w.rO1.id } })).status).toBe("PUBLISHED")
  })

  it("forum: yanıtlı açılış iletisi 'kaldırıldı' olur konu kalır; yalnız-S konusu DELETED; yanıtlar DELETED; sayaçlar tutarlı", async () => {
    const t1 = await prisma.forumTopic.findUniqueOrThrow({ where: { id: w.T1 } })
    expect(t1).toMatchObject({ status: "PUBLISHED", postCount: 2 })
    const first = await prisma.forumPost.findUniqueOrThrow({ where: { id: w.t1p1.id } })
    expect(first).toMatchObject({ status: "PUBLISHED", body: "*Bu ileti kaldırıldı.*" })
    expect((await prisma.forumPost.findUniqueOrThrow({ where: { id: w.t1p3.id } })).status).toBe("DELETED")
    expect((await prisma.forumPost.findUniqueOrThrow({ where: { id: w.t1p2.id } })).status).toBe("PUBLISHED")

    const t2 = await prisma.forumTopic.findUniqueOrThrow({ where: { id: w.T2 } })
    expect(t2).toMatchObject({ status: "DELETED", postCount: 0 })
    expect(await prisma.forumPost.count({ where: { topicId: w.T2, status: "PUBLISHED" } })).toBe(0)

    const t3 = await prisma.forumTopic.findUniqueOrThrow({ where: { id: w.T3 } })
    expect(t3).toMatchObject({ status: "PUBLISHED", postCount: 2 })
    expect((await prisma.forumPost.findUniqueOrThrow({ where: { id: w.t3p2.id } })).status).toBe("DELETED")
    expect(t3.lastPostId).toBe(w.t3p3.id)
    // O'nun iletileri duruyor
    expect(await prisma.forumPost.count({ where: { authorId: w.O.id, status: "PUBLISHED" } })).toBe(3)
    await expectConsistent(w)
  })

  it("konu sayfası: kaldırılan ileti gövdesi gösterilir, yazar 'Silinmiş üye'; DELETED konu bulunamaz", async () => {
    const page = (await loadTopicPage(w.cat.slug, `acct-${run}-d-t1`, 1))!
    expect(page.posts[0]).toMatchObject({ body: "*Bu ileti kaldırıldı.*", author: { displayName: "Silinmiş üye" } })
    expect(await loadTopicPage(w.cat.slug, `acct-${run}-d-t2`, 1)).toBeNull()
  })
})

// ---------------------------------------------------------------------------

describe("changePassword", () => {
  it("yanlış mevcut şifre genel mesajla reddedilir, hash değişmez", async () => {
    const u = await mkUser("pw1", { passwordHash: await hashPassword(PASSWORD) })
    const r = await changePassword({ userId: u.id, currentPassword: "yanlis-parola-123", newPassword: NEW_PASSWORD })
    expect(r).toMatchObject({ ok: false, reason: "wrong_current", message: "Mevcut şifre hatalı." })
    const after = await prisma.user.findUniqueOrThrow({ where: { id: u.id } })
    expect(after.passwordHash).toBe(u.passwordHash)
    expect(after.sessionsValidAfter).toBeNull()
    expect(mailTo(u.email)).toHaveLength(0)
  })

  it("başarıda yeni şifre geçerli, oturumlar düşer (sessionsValidAfter), sıfırlama jetonları silinir, bilgilendirme e-postası gider", async () => {
    const u = await mkUser("pw2", { passwordHash: await hashPassword(PASSWORD) })
    await prisma.emailToken.create({ data: { userId: u.id, type: "RESET_PASSWORD", tokenHash: `pw2-${run}`, expiresAt: new Date(Date.now() + 3600_000) } })
    const before = Date.now()
    const r = await changePassword({ userId: u.id, currentPassword: PASSWORD, newPassword: NEW_PASSWORD })
    expect(r).toEqual({ ok: true, email: u.email })
    const after = await prisma.user.findUniqueOrThrow({ where: { id: u.id } })
    expect(await verifyPassword(after.passwordHash!, NEW_PASSWORD)).toBe(true)
    expect(await verifyPassword(after.passwordHash!, PASSWORD)).toBe(false)
    expect(after.sessionsValidAfter!.getTime()).toBeGreaterThanOrEqual(before - 1000)
    expect(await prisma.emailToken.count({ where: { userId: u.id } })).toBe(0)
    await vi.waitFor(() => expect(mailTo(u.email)).toHaveLength(1))
    expect(mailTo(u.email)[0].subject).toBe("Campinly şifren değişti")
    expect(mailTo(u.email)[0].text).toContain("/sifremi-unuttum")
    expect(mailTo(u.email)[0].text).not.toContain(NEW_PASSWORD)
  })

  it("şifresiz (Google) üye: no_password", async () => {
    const u = await mkUser("pw3")
    expect(await changePassword({ userId: u.id, currentPassword: "x", newPassword: NEW_PASSWORD })).toMatchObject({ ok: false, reason: "no_password" })
  })

  it("hız sınırı: 5 deneme/saat (yanlış denemeler dahil), sonra rate", async () => {
    const u = await mkUser("pw4", { passwordHash: await hashPassword(PASSWORD) })
    for (let i = 0; i < 5; i++) expect(await changePassword({ userId: u.id, currentPassword: "yanlis-parola-123", newPassword: NEW_PASSWORD })).toMatchObject({ reason: "wrong_current" })
    expect(await changePassword({ userId: u.id, currentPassword: PASSWORD, newPassword: NEW_PASSWORD })).toMatchObject({ ok: false, reason: "rate" })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).passwordHash).toBe(u.passwordHash)
  })

  it("silinmiş hesap: unavailable", async () => {
    const u = await mkUser("pw5", { passwordHash: await hashPassword(PASSWORD), status: "DELETED", deletedAt: new Date() })
    expect(await changePassword({ userId: u.id, currentPassword: PASSWORD, newPassword: NEW_PASSWORD })).toMatchObject({ ok: false, reason: "unavailable" })
  })
})

describe("requestSetPassword (yalnızca Google üyesi)", () => {
  it("e-posta sahipliği bağlantısı gönderir (tek geçerli jeton)", async () => {
    const u = await mkUser("sp1")
    const r = await requestSetPassword(u.id)
    expect(r.ok).toBe(true)
    expect(await prisma.emailToken.count({ where: { userId: u.id, type: "RESET_PASSWORD" } })).toBe(1)
    await vi.waitFor(() => expect(mailTo(u.email)).toHaveLength(1))
    expect(mailTo(u.email)[0].text).toMatch(/\/sifre-sifirla\?token=[\w-]{20,}/)
    await requestSetPassword(u.id)
    expect(await prisma.emailToken.count({ where: { userId: u.id, type: "RESET_PASSWORD" } })).toBe(1)
  })
  it("şifresi olan, doğrulanmamış ya da silinmiş hesapta reddeder", async () => {
    const a = await mkUser("sp2", { passwordHash: await hashPassword(PASSWORD) })
    expect(await requestSetPassword(a.id)).toMatchObject({ ok: false, reason: "has_password" })
    const b = await mkUser("sp3", { emailVerified: null })
    expect(await requestSetPassword(b.id)).toMatchObject({ ok: false, reason: "unverified" })
    const c = await mkUser("sp4", { status: "DELETED", deletedAt: new Date() })
    expect(await requestSetPassword(c.id)).toMatchObject({ ok: false, reason: "unavailable" })
    expect(mailTo(a.email)).toHaveLength(0)
  })
})
