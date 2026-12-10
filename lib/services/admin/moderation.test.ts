/** Entegrasyon testi: dev DB + MinIO gerekir. Kendi kullanıcı/kamp/içeriğini oluşturup temizler. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { ForbiddenError } from "@/lib/authz"
import { prisma } from "@/lib/db"
import { createPost, createTopic } from "@/lib/services/forum"
import { approvePhotos } from "./photos-review"
import { putObject } from "@/lib/storage/s3"
import { publicUrl } from "@/lib/storage/url"
import {
  closeReports,
  InvalidStateError,
  listReportGroups,
  moderateContent,
  NoOpenReportsError,
  TargetNotFoundError,
  UnsupportedTargetError,
} from "./moderation"
import { actor, cleanup, mkCamp, mkReport, mkReview, mkUser, run } from "./test-helpers"

const userIds: string[] = []
const campIds: string[] = []
let mod: Awaited<ReturnType<typeof mkUser>>
let member: Awaited<ReturnType<typeof mkUser>>
let author: Awaited<ReturnType<typeof mkUser>>
let rep1: Awaited<ReturnType<typeof mkUser>>
let rep2: Awaited<ReturnType<typeof mkUser>>
let category = { id: "", slug: "" }
const exists = async (key: string) => (await fetch(publicUrl(key), { method: "HEAD" })).ok

beforeAll(async () => {
  mod = await mkUser(userIds, "mod", { role: "MODERATOR" })
  member = await mkUser(userIds, "mem")
  author = await mkUser(userIds, "aut", { approvedPostCount: 3 })
  rep1 = await mkUser(userIds, "r1")
  rep2 = await mkUser(userIds, "r2")
  category = await prisma.forumCategory.findFirstOrThrow({ orderBy: { order: "asc" }, select: { id: true, slug: true } })
})

afterAll(async () => {
  await cleanup({ userIds, campIds })
  await prisma.$disconnect()
})

describe("yorum gizle / yeniden yayınla gidiş-dönüşü", () => {
  it("puan özeti yeniden hesaplanır, şikâyetler kapanır, yazar sayacı düşer ve geri gelir; AuditLog içerik metni taşımaz", async () => {
    const camp = await mkCamp(campIds, "rv")
    const other = await mkUser(userIds, "rvo")
    const bad = await mkReview(camp.id, author.id, 5, "GİZLİ-METİN-ASLA-DENETİMDE-OLMAMALI bu yorum çok uzun bir yorum")
    await mkReview(camp.id, other.id, 1)
    await mkReport(rep1.id, "REVIEW", bad.id, "SPAM", "reklam")
    await mkReport(rep2.id, "REVIEW", bad.id, "HAKARET")
    expect(await prisma.campsite.findUniqueOrThrow({ where: { id: camp.id } })).toMatchObject({ ratingCount: 2, ratingAvg: 3 })

    const res = await moderateContent(actor(mod), { targetType: "REVIEW", targetId: bad.id, op: "hide", reason: "reklam içeriyor", ip: "1.2.3.4" })
    expect(res).toMatchObject({ state: "HIDDEN", resolvedReports: 2 })
    expect(res.tags).toContain(`campsite:${camp.slug}`)
    expect(res.tags).toContain(`user:${author.id}`)
    expect(await prisma.campsite.findUniqueOrThrow({ where: { id: camp.id } })).toMatchObject({ ratingCount: 1, ratingAvg: 1, reviewCount: 1 })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: author.id } })).approvedPostCount).toBe(2)
    const reports = await prisma.report.findMany({ where: { targetId: bad.id } })
    expect(reports.every((r) => r.status === "RESOLVED" && r.handledById === mod.id && r.handledAt && r.resolution === "hidden")).toBe(true)
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { targetId: bad.id, action: "review.hide" } })
    expect(audit).toMatchObject({ actorId: mod.id, targetType: "REVIEW", ip: "1.2.3.4" })
    expect(JSON.stringify(audit)).not.toContain("GİZLİ-METİN")
    expect(JSON.stringify(audit)).not.toContain("@test.local")
    expect(audit.metadata).toMatchObject({ reason: "reklam içeriyor", targetUserId: author.id, resolvedReports: 2 })

    // Aynı içeriği tekrar gizlemek geçersiz durum
    await expect(moderateContent(actor(mod), { targetType: "REVIEW", targetId: bad.id, op: "hide" })).rejects.toBeInstanceOf(InvalidStateError)

    const back = await moderateContent(actor(mod), { targetType: "REVIEW", targetId: bad.id, op: "restore" })
    expect(back.state).toBe("PUBLISHED")
    expect(await prisma.campsite.findUniqueOrThrow({ where: { id: camp.id } })).toMatchObject({ ratingCount: 2, ratingAvg: 3, reviewCount: 2 })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: author.id } })).approvedPostCount).toBe(3)
    expect(await prisma.auditLog.count({ where: { targetId: bad.id, action: "review.restore" } })).toBe(1)
  })

  it("silinen içerik geri yayınlanamaz; üye yetkisizdir; USER/CAMPSITE hedefinde içerik eylemi yok", async () => {
    const camp = await mkCamp(campIds, "rv2")
    const r = await mkReview(camp.id, author.id, 4)
    await expect(moderateContent(actor(member), { targetType: "REVIEW", targetId: r.id, op: "hide" })).rejects.toBeInstanceOf(ForbiddenError)
    await moderateContent(actor(mod), { targetType: "REVIEW", targetId: r.id, op: "delete" })
    await expect(moderateContent(actor(mod), { targetType: "REVIEW", targetId: r.id, op: "restore" })).rejects.toBeInstanceOf(InvalidStateError)
    expect((await prisma.review.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("DELETED")
    await expect(moderateContent(actor(mod), { targetType: "USER", targetId: member.id, op: "hide" })).rejects.toBeInstanceOf(UnsupportedTargetError)
    await expect(moderateContent(actor(mod), { targetType: "REVIEW", targetId: "yokyokyokyokyok", op: "hide" })).rejects.toBeInstanceOf(TargetNotFoundError)
  })
})

describe("forum", () => {
  it("ilk ileti gizlenince konu da gizlenir, yeniden yayınlanınca konu geri açılır; konu ve ileti şikâyetleri birlikte kapanır", async () => {
    const t = await createTopic(author.id, { category, title: `Moderasyon konusu ${run}`, body: "Açılış iletisi, yeterince uzun bir gövde." })
    const reply = await createPost(rep1.id, { topicId: t.topicId, body: "Bir yanıt, yeterince uzun bir gövde." })
    await mkReport(rep1.id, "FORUM_POST", t.postId)
    await mkReport(rep2.id, "FORUM_TOPIC", t.topicId, "DIGER", "başka sebep")

    const res = await moderateContent(actor(mod), { targetType: "FORUM_POST", targetId: t.postId, op: "hide" })
    expect(res.resolvedReports).toBe(2)
    expect(await prisma.forumTopic.findUniqueOrThrow({ where: { id: t.topicId } })).toMatchObject({ status: "HIDDEN", postCount: 1 })
    expect((await prisma.forumPost.findUniqueOrThrow({ where: { id: t.postId } })).status).toBe("HIDDEN")
    expect(res.tags).toContain(`forum:topic:${t.topicId}`)
    expect(res.tags).toContain(`forum:cat:${category.slug}`)

    const back = await moderateContent(actor(mod), { targetType: "FORUM_TOPIC", targetId: t.topicId, op: "restore" })
    expect(back.state).toBe("PUBLISHED")
    expect(await prisma.forumTopic.findUniqueOrThrow({ where: { id: t.topicId } })).toMatchObject({ status: "PUBLISHED", postCount: 2 })
    expect((await prisma.forumPost.findUniqueOrThrow({ where: { id: t.postId } })).status).toBe("PUBLISHED")

    // Yanıt gizle: sayaçlar ve son ileti yeniden hesaplanır; konu yayında kalır
    const hidReply = await moderateContent(actor(mod), { targetType: "FORUM_POST", targetId: reply.postId, op: "hide" })
    expect(hidReply.tags).toContain(`user:${rep1.id}`)
    expect(await prisma.forumTopic.findUniqueOrThrow({ where: { id: t.topicId } })).toMatchObject({ status: "PUBLISHED", postCount: 1, lastPostId: t.postId })
    await moderateContent(actor(mod), { targetType: "FORUM_POST", targetId: reply.postId, op: "restore" })
    expect(await prisma.forumTopic.findUniqueOrThrow({ where: { id: t.topicId } })).toMatchObject({ postCount: 2, lastPostId: reply.postId })
  })
})

describe("yorum yanıtı", () => {
  it("gizle/yeniden yayınla durumu değiştirir ve kamp etiketini döndürür", async () => {
    const camp = await mkCamp(campIds, "rp")
    const r = await mkReview(camp.id, author.id, 4)
    const rp = await prisma.reviewReply.create({ data: { reviewId: r.id, authorId: member.id, body: "yanıt" } })
    const res = await moderateContent(actor(mod), { targetType: "REVIEW_REPLY", targetId: rp.id, op: "hide" })
    expect(res.tags).toContain(`campsite:${camp.slug}`)
    expect((await prisma.reviewReply.findUniqueOrThrow({ where: { id: rp.id } })).status).toBe("HIDDEN")
    await moderateContent(actor(mod), { targetType: "REVIEW_REPLY", targetId: rp.id, op: "restore" })
    expect((await prisma.reviewReply.findUniqueOrThrow({ where: { id: rp.id } })).status).toBe("PUBLISHED")
  })
})

describe("fotoğraf", () => {
  it("silmek sayaç ve kapağı düzeltir, depo nesnelerini siler; gizle/yeniden yayınla sayaç gidiş-dönüşü", async () => {
    const camp = await mkCamp(campIds, "ph")
    await prisma.user.update({ where: { id: author.id }, data: { approvedPostCount: 3 } })
    const keys = [`test/adm-${run}/a-320.webp`, `test/adm-${run}/a-800.webp`]
    for (const k of keys) await putObject(k, Buffer.from("x"), "image/webp")
    const photo = await prisma.photo.create({
      data: { uploaderId: author.id, source: "USER", campsiteId: camp.id, storageKey: keys[1], width: 800, height: 600, variants: { "320": keys[0], "800": keys[1] }, status: "PUBLISHED" },
    })
    await prisma.campsite.update({ where: { id: camp.id }, data: { photoCount: 1, coverPhotoId: photo.id } })
    await mkReport(rep1.id, "PHOTO", photo.id)

    await moderateContent(actor(mod), { targetType: "PHOTO", targetId: photo.id, op: "hide" })
    expect(await prisma.campsite.findUniqueOrThrow({ where: { id: camp.id } })).toMatchObject({ photoCount: 0, coverPhotoId: null })
    // Doğrudan yayınlanmış (onay kuyruğundan geçmemiş) fotoğraf sayaca hiç girmedi: sayaç oynamaz
    expect((await prisma.user.findUniqueOrThrow({ where: { id: author.id } })).approvedPostCount).toBe(3)
    const hideAudit = await prisma.auditLog.findFirstOrThrow({ where: { targetId: photo.id, action: "photo.hide" } })
    expect(hideAudit.metadata).toMatchObject({ clearedCoverPhotoId: photo.id, approvedAdjusted: false })
    // Yeniden yayınlayınca kapak hâlâ boşsa geri konur
    await moderateContent(actor(mod), { targetType: "PHOTO", targetId: photo.id, op: "restore" })
    expect(await prisma.campsite.findUniqueOrThrow({ where: { id: camp.id } })).toMatchObject({ photoCount: 1, coverPhotoId: photo.id })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: author.id } })).approvedPostCount).toBe(3)

    expect(await exists(keys[0])).toBe(true)
    await moderateContent(actor(mod), { targetType: "PHOTO", targetId: photo.id, op: "delete" })
    expect((await prisma.photo.findUniqueOrThrow({ where: { id: photo.id } })).status).toBe("DELETED")
    expect((await prisma.campsite.findUniqueOrThrow({ where: { id: camp.id } })).photoCount).toBe(0)
    expect(await exists(keys[0])).toBe(false)
    expect(await exists(keys[1])).toBe(false)
  })
})

describe("approvedPostCount tutarlılığı", () => {
  it("onay kuyruğundan geçen fotoğraf: gizle −1, yeniden yayınla +1; 0'a kenetlenmiş yorum geri yayınlamada sayacı şişirmez", async () => {
    const camp = await mkCamp(campIds, "ap")
    const u = await mkUser(userIds, "apu", { approvedPostCount: 0 })
    const photo = await prisma.photo.create({ data: { uploaderId: u.id, source: "USER", campsiteId: camp.id, storageKey: `test/none-${run}-ap`, width: 1, height: 1, variants: {}, status: "PENDING" } })
    await approvePhotos(actor(mod), [photo.id])
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).approvedPostCount).toBe(1)
    await moderateContent(actor(mod), { targetType: "PHOTO", targetId: photo.id, op: "hide" })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).approvedPostCount).toBe(0)
    await moderateContent(actor(mod), { targetType: "PHOTO", targetId: photo.id, op: "restore" })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).approvedPostCount).toBe(1)

    // Sayaç zaten 0 (yorum doğrudan eklendi): düşüş kenetlenir, geri yayınlama +1 eklemez
    const r = await mkReview(camp.id, u.id, 4)
    await prisma.user.update({ where: { id: u.id }, data: { approvedPostCount: 0 } })
    await moderateContent(actor(mod), { targetType: "REVIEW", targetId: r.id, op: "hide" })
    await moderateContent(actor(mod), { targetType: "REVIEW", targetId: r.id, op: "restore" })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).approvedPostCount).toBe(0)
  })
})

describe("görünen kamp adı", () => {
  it("çöp OSM adı ('1') önizlemede sitenin görünen ad kuralıyla gelir", async () => {
    const camp = await mkCamp(campIds, "dn")
    await prisma.campsite.update({ where: { id: camp.id }, data: { name: "1" } })
    const r = await mkReview(camp.id, author.id, 4)
    await mkReport(rep1.id, "REVIEW", r.id)
    const g = (await listReportGroups(actor(mod), { targetType: "REVIEW" })).items.find((x) => x.targetId === r.id)!
    expect(g.preview.title).toBe("İsimsiz kamp alanı")
  })
})

describe("şikâyeti kapatma", () => {
  it("reddet DISMISSED yapar, içerik dokunulmaz; ikinci kez açık şikâyet yok; AuditLog yazılır", async () => {
    const camp = await mkCamp(campIds, "ds")
    const r = await mkReview(camp.id, author.id, 4)
    await mkReport(rep1.id, "REVIEW", r.id)
    await mkReport(rep2.id, "REVIEW", r.id, "TELIF")
    const res = await closeReports(actor(mod), { targetType: "REVIEW", targetId: r.id, mode: "dismiss", reason: "sorun yok", ip: "unknown" })
    expect(res.closed).toBe(2)
    const rows = await prisma.report.findMany({ where: { targetId: r.id } })
    expect(rows.every((x) => x.status === "DISMISSED" && x.handledById === mod.id && x.resolution === "dismissed")).toBe(true)
    expect((await prisma.review.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("PUBLISHED")
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { targetId: r.id, action: "report.dismiss" } })
    expect(audit.ip).toBeNull() // "unknown" yazılmaz
    expect(audit.metadata).toMatchObject({ resolvedReports: 2, targetUserId: author.id })
    await expect(closeReports(actor(mod), { targetType: "REVIEW", targetId: r.id, mode: "dismiss" })).rejects.toBeInstanceOf(NoOpenReportsError)
  })

  it("USER hedefi çözüldü olarak kapatılır; üye kapatamaz", async () => {
    await mkReport(rep1.id, "USER", member.id, "HAKARET")
    await expect(closeReports(actor(member), { targetType: "USER", targetId: member.id, mode: "resolve" })).rejects.toBeInstanceOf(ForbiddenError)
    const res = await closeReports(actor(mod), { targetType: "USER", targetId: member.id, mode: "resolve" })
    expect(res.closed).toBe(1)
    expect((await prisma.report.findFirstOrThrow({ where: { targetId: member.id } })).status).toBe("RESOLVED")
    expect(await prisma.auditLog.count({ where: { targetId: member.id, action: "report.resolve" } })).toBe(1)
  })
})

describe("şikâyet listesi", () => {
  it("hedef bazında gruplar: sayı, nedenler, notlar, önizleme; eksik hedef MISSING; moderatör çıktısında e-posta yok", async () => {
    const camp = await mkCamp(campIds, "ls")
    const r = await mkReview(camp.id, author.id, 2, "Bu bir **önizleme** denemesi, yeterince uzun gövde.")
    await mkReport(rep1.id, "REVIEW", r.id, "SPAM", "ilk not")
    await mkReport(rep2.id, "REVIEW", r.id, "SPAM")
    const ghost = "ghostghostghostghost1"
    await mkReport(rep1.id, "FORUM_POST", ghost, "DIGER", "yok")

    const page = await listReportGroups(actor(mod), { status: "OPEN", targetType: "REVIEW" })
    const g = page.items.find((x) => x.targetId === r.id)!
    expect(g).toMatchObject({ reportCount: 2, status: "OPEN", targetType: "REVIEW" })
    expect(g.reasons).toEqual([{ reason: "SPAM", count: 2 }])
    expect(g.notes).toEqual(["ilk not"])
    expect(g.preview).toMatchObject({ found: true, state: "PUBLISHED", typeLabel: "Yorum", contextHref: `/kamp/${camp.slug}#y-${r.id}` })
    expect(g.preview.excerpt).toContain("önizleme")
    expect(g.preview.author).toMatchObject({ id: author.id, username: author.username, href: `/admin/kullanicilar/${author.id}` })
    expect(g.preview.actions).toMatchObject({ hide: true, restore: false, delete: true, warnAuthor: true, suspendAuthor: true })

    const all = await listReportGroups(actor(mod), { status: "OPEN", targetType: "FORUM_POST" })
    const miss = all.items.find((x) => x.targetId === ghost)!
    expect(miss.preview).toMatchObject({ found: false, state: "MISSING", contextHref: null, author: null })
    expect(miss.preview.actions).toMatchObject({ hide: false, delete: false })

    const json = JSON.stringify([page, all])
    expect(json).not.toContain("@test.local")
    expect(json).not.toContain('"email"')
    await expect(listReportGroups(actor(member), {})).rejects.toBeInstanceOf(ForbiddenError)
  })

  it("moderatör moderatörü/admin'i uyaramaz: önizleme eylemleri kapalı", async () => {
    const mod2 = await mkUser(userIds, "mod2", { role: "MODERATOR" })
    const camp = await mkCamp(campIds, "ls2")
    const r = await mkReview(camp.id, mod2.id, 4)
    await mkReport(rep1.id, "REVIEW", r.id)
    const page = await listReportGroups(actor(mod), { targetType: "REVIEW" })
    expect(page.items.find((x) => x.targetId === r.id)!.preview.actions).toMatchObject({ hide: true, warnAuthor: false, suspendAuthor: false })
  })
})
