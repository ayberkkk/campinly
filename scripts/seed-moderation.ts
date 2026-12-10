import "dotenv/config"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { prisma } from "@/lib/db"
import { lookupAdmin } from "@/lib/geo/admin"
import { setCampsiteLocation } from "@/lib/geo/campsites"
import { storeImage } from "@/lib/images"
import { createTopic, recomputeTopic } from "@/lib/services/forum"
import { recomputeCampsiteStats } from "@/lib/services/reviews"
import type { ModWarningPayload } from "@/lib/services/notifications"
import type { Prisma } from "@/lib/generated/prisma/client"

/**
 * Moderasyon paneli için YEREL örnek veri (aşama f). `npm run db:seed:moderation`; önce `npm run db:seed` çalışmış olmalı.
 * Idempotent: tekrar çalıştırmak çoğaltmaz. Seed kullanıcılarına dokunmaz (yalnızca şikâyet eden olarak kullanır);
 * kendi "deneme" üyelerini ve "[Deneme]" işaretli içeriklerini oluşturur. Yalnızca yerel veritabanı. E-posta göndermez.
 * Server-only servisleri içe aktardığı için `tsx --conditions=react-server` ile çalışır.
 */

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"])
function hostOf(url: string | undefined): string {
  try {
    return new URL(url ?? "").hostname
  } catch {
    return ""
  }
}

const MARK = "[Deneme]"
const PHOTOS = ["kiyi.jpg", "vadi.jpg", "sis.jpg", "gece.jpg", "karavan.jpg", "aile.jpg"]

async function ensureUser(key: string, displayName: string) {
  const email = `deneme-${key}@campinly.local`
  return (
    (await prisma.user.findUnique({ where: { email } })) ??
    (await prisma.user.create({
      data: { email, username: `deneme_${key}`, displayName: `${displayName} ${MARK}`, emailVerified: new Date(), bio: "Moderasyon denemesi için oluşturulmuş örnek hesap." },
    }))
  )
}

async function uploadPhoto(args: { uploaderId: string; campsiteId: string; caption: string; status: "PUBLISHED" | "PENDING"; file: string }) {
  const existing = await prisma.photo.findFirst({ where: { uploaderId: args.uploaderId, campsiteId: args.campsiteId, caption: args.caption } })
  if (existing) return existing
  const input = await readFile(path.join(process.cwd(), "public", "foto", args.file))
  const stored = await storeImage(input, `campsites/${args.campsiteId}`)
  const photo = await prisma.photo.create({
    data: { uploaderId: args.uploaderId, source: "USER", campsiteId: args.campsiteId, storageKey: stored.storageKey, width: stored.width, height: stored.height, variants: stored.variants, caption: args.caption, status: args.status },
  })
  if (args.status === "PUBLISHED") {
    await prisma.$executeRaw`UPDATE "Campsite" c SET "photoCount" = (SELECT count(*)::int FROM "Photo" p WHERE p."campsiteId" = c."id" AND p."status" = 'PUBLISHED') WHERE c."id" = ${args.campsiteId}`
  }
  return photo
}

type Reason = "SPAM" | "HAKARET" | "YANLIS_BILGI" | "TELIF" | "DIGER"
type TargetType = "REVIEW" | "REVIEW_REPLY" | "FORUM_TOPIC" | "FORUM_POST" | "PHOTO" | "USER" | "CAMPSITE"

async function report(reporterId: string, targetType: TargetType, targetId: string, reason: Reason, note?: string, extra: Partial<Prisma.ReportUncheckedCreateInput> = {}) {
  const exists = await prisma.report.findFirst({ where: { reporterId, targetType, targetId, status: extra.status ?? "OPEN" } })
  if (exists) return false
  await prisma.report.create({ data: { reporterId, targetType, targetId, reason, note: note ?? null, ...extra } })
  return true
}

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Moderasyon örnek verisi production ortamında çalışmaz.")
  if (!LOCAL_HOSTS.has(hostOf(process.env.DATABASE_URL))) throw new Error("Yalnızca yerel veritabanına yüklenir (DATABASE_URL yerel değil).")
  if (!LOCAL_HOSTS.has(hostOf(process.env.S3_ENDPOINT ?? "http://localhost:9010"))) throw new Error("Yalnızca yerel depoya yüklenir (S3_ENDPOINT yerel değil).")
  const [reporters, mod, camps, category] = await Promise.all([
    prisma.user.findMany({ where: { username: { in: ["kampci_ayse", "kampci_mehmet", "kampci_zeynep"] } }, orderBy: { username: "asc" } }),
    prisma.user.findUnique({ where: { username: "moderator" } }),
    prisma.campsite.findMany({ where: { status: "PUBLISHED" }, orderBy: { slug: "asc" }, take: 3, select: { id: true, slug: true } }),
    prisma.forumCategory.findFirst({ orderBy: { order: "asc" }, select: { id: true, slug: true } }),
  ])
  if (reporters.length < 3 || !mod || camps.length < 3 || !category) throw new Error("Önce `npm run db:seed` çalıştır (seed üyeleri, kamplar ve forum kategorileri gerekli).")
  const [r1, r2, r3] = reporters
  const [campA, campB, campC] = camps

  const spammer = await ensureUser("spamci", "Spamcı")
  const newbie1 = await ensureUser("yeni1", "Yeni üye 1")
  const newbie2 = await ensureUser("yeni2", "Yeni üye 2")

  // --- Şikâyet edilen içerikler (yazar: deneme_spamci) ---
  const review =
    (await prisma.review.findUnique({ where: { campsiteId_authorId: { campsiteId: campA.id, authorId: spammer.id } } })) ??
    (await prisma.review.create({
      data: { campsiteId: campA.id, authorId: spammer.id, overall: 5, body: `${MARK} Harika bir yer, kesinlikle gelin! En ucuz kamp ekipmanı için profilimdeki bağlantıya tıklayın, indirim kodu KAMP50.`, visitedOn: new Date("2026-06-01"), stayType: "TENT" },
    }))
  await prisma.$transaction((tx) => recomputeCampsiteStats(tx, campA.id))
  // İkinci deneme yorumu (kamp B) ve ona yanıt: seed üyelerinin içeriğine dokunulmaz.
  const review2 =
    (await prisma.review.findUnique({ where: { campsiteId_authorId: { campsiteId: campB.id, authorId: newbie2.id } } })) ??
    (await prisma.review.create({ data: { campsiteId: campB.id, authorId: newbie2.id, overall: 2, body: `${MARK} Pek beğenmedim ama bu da bir görüş.`, visitedOn: new Date("2026-07-01"), stayType: "CAR" } }))
  await prisma.$transaction((tx) => recomputeCampsiteStats(tx, campB.id))
  const reply =
    (await prisma.reviewReply.findFirst({ where: { authorId: spammer.id, reviewId: review2.id } })) ??
    (await prisma.reviewReply.create({ data: { reviewId: review2.id, authorId: spammer.id, body: `${MARK} Bu yorum yalan, orası harika bir yer, sakın dinlemeyin!!` } }))

  let topic = await prisma.forumTopic.findFirst({ where: { authorId: spammer.id, title: { startsWith: MARK } } })
  if (!topic) {
    const created = await createTopic(spammer.id, { category, title: `${MARK} Ucuz çadır ve karavan satışı`, body: "Herkese merhaba, sıfır çadır ve karavan ekipmanı satıyorum. Fiyat için özel mesaj atın, çok uygun fiyatlar!" })
    topic = await prisma.forumTopic.findUniqueOrThrow({ where: { id: created.topicId } })
  }
  // createPost bildirim/e-posta tetikler; seed'de doğrudan yazılır (bildirim ve e-posta yok).
  const replyPost =
    (await prisma.forumPost.findFirst({ where: { topicId: topic.id, authorId: newbie1.id, isFirstPost: false } })) ??
    (await prisma.$transaction(async (tx) => {
      const p = await tx.forumPost.create({ data: { topicId: topic.id, authorId: newbie1.id, body: `${MARK} Bu konu tam bir reklam, kimse inanmasın. Hepiniz aptalsınız!` } })
      await recomputeTopic(tx, topic.id)
      return p
    }))

  const publishedPhoto = await uploadPhoto({ uploaderId: spammer.id, campsiteId: campB.id, caption: `${MARK} Şüpheli fotoğraf (telif?)`, status: "PUBLISHED", file: "hero.jpg" })

  // --- Açık şikâyetler: her hedef türünden ---
  let created = 0
  const add = async (...a: Parameters<typeof report>) => void ((await report(...a)) && created++)
  await add(r1.id, "REVIEW", review.id, "SPAM", "Reklam ve bağlantı içeriyor.")
  await add(r2.id, "REVIEW", review.id, "SPAM")
  await add(r3.id, "REVIEW", review.id, "YANLIS_BILGI", "Buraya hiç gitmemiş gibi görünüyor.")
  await add(r1.id, "REVIEW_REPLY", reply.id, "HAKARET", "Kişisel saldırı.")
  await add(r2.id, "FORUM_TOPIC", topic.id, "SPAM", "Satış reklamı.")
  await add(r3.id, "FORUM_TOPIC", topic.id, "DIGER", "Forum kurallarına aykırı ticari paylaşım.")
  await add(r1.id, "FORUM_POST", replyPost.id, "HAKARET")
  await add(r2.id, "PHOTO", publishedPhoto.id, "TELIF", "Bu fotoğraf bir web sitesinden alınmış.")
  await add(r1.id, "USER", spammer.id, "SPAM", "Birçok yerde aynı reklamı paylaşıyor.")
  await add(r3.id, "USER", spammer.id, "DIGER", "Hesap sahte görünüyor.")
  await add(r2.id, "CAMPSITE", campC.id, "YANLIS_BILGI", "Alan kapanmış, artık kamp yapılamıyor.")

  // --- Çözülmüş/reddedilmiş örnekler (filtreler için) ---
  await report(r3.id, "REVIEW", review2.id, "DIGER", "Beğenmedim.", { status: "DISMISSED", handledById: mod.id, handledAt: new Date(Date.now() - 2 * 86_400_000), resolution: "dismissed" })

  // --- Onay bekleyen fotoğraflar ---
  const pendings = [
    { who: newbie1, camp: campA, file: PHOTOS[0], cap: `${MARK} Onay bekliyor: sabah kıyı` },
    { who: newbie1, camp: campB, file: PHOTOS[1], cap: `${MARK} Onay bekliyor: vadi manzarası` },
    { who: newbie2, camp: campA, file: PHOTOS[2], cap: `${MARK} Onay bekliyor: sisli orman` },
    { who: newbie2, camp: campC, file: PHOTOS[3], cap: `${MARK} Onay bekliyor: gece kamp ateşi` },
  ]
  for (const p of pendings) await uploadPhoto({ uploaderId: p.who.id, campsiteId: p.camp.id, caption: p.cap, status: "PENDING", file: p.file })

  // --- Uyarı geçmişi (deneme_spamci) ---
  const warned = await prisma.auditLog.findFirst({ where: { action: "user.warn", targetId: spammer.id } })
  if (!warned) {
    const message = "Forumda ve yorumlarda tekrar tekrar reklam paylaşıyorsun. Lütfen topluluk kurallarına uy."
    const payload: ModWarningPayload = { message }
    await prisma.notification.create({ data: { userId: spammer.id, type: "MOD_WARNING", payload: payload as unknown as Prisma.InputJsonObject, createdAt: new Date(Date.now() - 3 * 86_400_000) } })
    await prisma.auditLog.create({
      data: { actorId: mod.id, action: "user.warn", targetType: "USER", targetId: spammer.id, metadata: { targetUserId: spammer.id, messageLength: message.length }, createdAt: new Date(Date.now() - 3 * 86_400_000) },
    })
  }

  // --- Bekleyen kamp önerileri (3; slug sabit, tekrar çalıştırmada çoğalmaz) ---
  const suggestions = [
    { slug: "deneme-oneri-cam-alti", name: `Çam Altı Kamp Yeri ${MARK}`, who: newbie1, lat: 36.4206, lng: 30.4733, note: "Yol kenarında, su var." },
    { slug: "deneme-oneri-gol-kenari", name: `Göl Kenarı Karavan Alanı ${MARK}`, who: newbie2, lat: 37.8667, lng: 30.8683, note: "Karavanlar için düz zemin." },
    { slug: "deneme-oneri-yayla-duzu", name: `Yayla Düzü ${MARK}`, who: spammer, lat: 40.6064, lng: 31.2831, note: "Yazın serin, ücretsiz." },
  ]
  for (const sg of suggestions) {
    const admin = (await lookupAdmin(prisma, [{ key: "k", lat: sg.lat, lng: sg.lng }])).get("k")
    const geo = { provinceId: admin?.provinceId ?? null, districtId: admin?.districtId ?? null }
    const ex = await prisma.campsite.findUnique({ where: { slug: sg.slug }, select: { id: true } })
    // Var olan öneri güncellenir (eski sürümde il/ilçe atanamıyordu); yoksa oluşturulur. Tekrar çalıştırmada çoğalmaz.
    const c = ex
      ? await prisma.campsite.update({ where: { id: ex.id }, data: geo, select: { id: true } })
      : await prisma.campsite.create({
          data: { slug: sg.slug, name: sg.name, kind: sg.name.includes("Karavan") ? "CARAVAN_SITE" : "CAMP_SITE", source: "USER", status: "PENDING", submittedById: sg.who.id, suggestionNote: sg.note, fee: "UNKNOWN", tentsAllowed: true, ...geo },
          select: { id: true },
        })
    await setCampsiteLocation(c.id, { lat: sg.lat, lng: sg.lng })
  }

  const [open, pending] = await Promise.all([prisma.report.count({ where: { status: "OPEN" } }), prisma.photo.count({ where: { status: "PENDING" } })])
  console.log(`Moderasyon örnek verisi hazır: ${created} yeni şikâyet; toplam açık şikâyet ${open}, bekleyen fotoğraf ${pending}.`)
  console.log(`Deneme üyeleri: ${[spammer, newbie1, newbie2].map((u) => `@${u.username}`).join(", ")} (parolasız; giriş yapılamaz).`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
