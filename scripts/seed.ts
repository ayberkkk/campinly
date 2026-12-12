import "dotenv/config"
import { prisma } from "@/lib/db"
import { hashPassword } from "@/lib/auth/password"
import { setCampsiteLocation } from "@/lib/geo"
import { slugify } from "@/lib/slug"
import { CONSENT_VERSIONS } from "@/lib/services/consent"
import provinces from "@/data/provinces.json"
import { SEED_CAMPSITES, SEED_REVIEWS } from "@/data/seed/campsites"
import { SEED_BADGES, SEED_FORUM_CATEGORIES, SEED_FORUM_TOPICS } from "@/data/seed/forum"

/**
 * Geliştirme seed'i. Idempotent: tekrar çalıştırmak kayıt çoğaltmaz, mevcut şifre/içeriği ezmez.
 * `--temel` (npm run db:seed:base): yalnızca iller, forum kategorileri ve rozetler; hesap/örnek içerik açmaz, üretimde güvenlidir.
 * Diğer hali üretimde çalışmaz (bilinen parolalı admin hesabı oluşturur) — bilerek istenirse SEED_ALLOW_PRODUCTION=1.
 */

function dbHost(): string {
  try {
    return new URL(process.env.DATABASE_URL ?? "").hostname
  } catch {
    return ""
  }
}
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "db"])
const isLocalDb = LOCAL_HOSTS.has(dbHost())

// Bilinen varsayılan parola yalnızca yerel veritabanında; uzak DB'de SEED_PASSWORD zorunlu.
const DEV_PASSWORD = process.env.SEED_PASSWORD || (isLocalDb ? "Campinly-Dev-2026!" : "")

const USERS = [
  { key: "admin", email: "admin@campinly.local", username: "admin", displayName: "Campinly Yönetici", role: "ADMIN", bio: "Geliştirme ortamı yönetici hesabı." },
  { key: "moderator", email: "moderator@campinly.local", username: "moderator", displayName: "Campinly Moderatör", role: "MODERATOR", bio: "Geliştirme ortamı moderatör hesabı." },
  { key: "ayse", email: "ayse@campinly.local", username: "kampci_ayse", displayName: "Ayşe (örnek üye)", role: "MEMBER", bio: "Ege kıyılarında hafta sonu çadır kampı. Örnek seed hesabı.", equipment: ["TENT"] },
  { key: "mehmet", email: "mehmet@campinly.local", username: "kampci_mehmet", displayName: "Mehmet (örnek üye)", role: "MEMBER", bio: "Karavanla Anadolu rotaları. Örnek seed hesabı.", equipment: ["CARAVAN", "CAR"] },
  { key: "zeynep", email: "zeynep@campinly.local", username: "kampci_zeynep", displayName: "Zeynep (örnek üye)", role: "MEMBER", bio: "Yeni başlayan kampçı. Örnek seed hesabı.", equipment: ["TENT"] },
] as const

type UserKey = (typeof USERS)[number]["key"]

async function seedProvinces() {
  for (const p of provinces) {
    const slug = slugify(p.name)
    await prisma.province.upsert({
      where: { plateCode: p.plateCode },
      create: { name: p.name, slug, plateCode: p.plateCode },
      update: { name: p.name, slug },
    })
  }
  console.log(`  iller: ${provinces.length}`)
}

async function seedUsers(): Promise<Record<UserKey, string>> {
  const ids = {} as Record<UserKey, string>
  const passwordHash = await hashPassword(DEV_PASSWORD)
  const now = new Date()
  for (const u of USERS) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      // Mevcut kullanıcıda parola/rol vb. ezilmez
      update: {},
      create: {
        email: u.email,
        emailVerified: now,
        passwordHash,
        username: u.username,
        displayName: u.displayName,
        bio: u.bio,
        role: u.role,
        equipment: "equipment" in u ? [...u.equipment] : [],
      },
    })
    ids[u.key] = user.id
    const hasConsent = await prisma.consentRecord.count({ where: { userId: user.id, type: "KVKK_AYDINLATMA" } })
    if (!hasConsent) {
      await prisma.consentRecord.createMany({
        data: [
          { userId: user.id, type: "KVKK_AYDINLATMA", version: CONSENT_VERSIONS.KVKK_AYDINLATMA },
          { userId: user.id, type: "ACIK_RIZA_YURTDISI", version: CONSENT_VERSIONS.ACIK_RIZA_YURTDISI },
        ],
      })
    }
  }
  console.log(`  kullanıcılar: ${USERS.length}`)
  return ids
}

async function seedCampsites(users: Record<UserKey, string>): Promise<Map<string, string>> {
  const byName = new Map<string, string>()
  const provinceBySlug = new Map((await prisma.province.findMany({ select: { id: true, slug: true } })).map((p) => [p.slug, p.id]))
  for (const c of SEED_CAMPSITES) {
    const provinceId = provinceBySlug.get(c.provinceSlug)
    if (!provinceId) throw new Error(`İl bulunamadı: ${c.provinceSlug} (${c.name})`)
    const slug = slugify(c.name)
    const data = {
      name: c.name,
      description: c.description,
      source: c.source,
      officialRef: c.source === "OFFICIAL" ? `seed:${slug}` : null,
      kind: c.kind ?? "CAMP_SITE",
      provinceId,
      hasWater: c.hasWater ?? null,
      hasElectricity: c.hasElectricity ?? null,
      hasShower: c.hasShower ?? null,
      hasToilet: c.hasToilet ?? null,
      petsAllowed: c.petsAllowed ?? null,
      tentsAllowed: c.tentsAllowed ?? null,
      caravansAllowed: c.caravansAllowed ?? null,
      nearSea: c.nearSea ?? null,
      forested: c.forested ?? null,
      fee: c.fee ?? "UNKNOWN",
      feeNote: c.feeNote ?? null,
      status: "PUBLISHED" as const,
      submittedById: c.source === "USER" ? users.mehmet : null,
      reviewedById: users.moderator,
    }
    // Tekrar çalıştırmada admin düzeltmelerini ezmemek için mevcut kayıt güncellenmez.
    const existing = await prisma.campsite.findUnique({ where: { slug }, select: { id: true } })
    // Kayıt + konum tek işlemde: yarım kalırsa konumsuz kayıt oluşmaz.
    const id = existing
      ? existing.id
      : await prisma.$transaction(async (tx) => {
          const created = await tx.campsite.create({ data: { slug, ...data } })
          await setCampsiteLocation(created.id, { lat: c.lat, lng: c.lng }, tx)
          return created.id
        })
    // Önceki yarım çalışmalardan kalan konumsuz kayıtları onar.
    const [{ missing }] = await prisma.$queryRaw<{ missing: boolean }[]>`SELECT ("location" IS NULL) AS missing FROM "Campsite" WHERE "id" = ${id}`
    if (missing) await setCampsiteLocation(id, { lat: c.lat, lng: c.lng })
    byName.set(c.name, id)
  }
  console.log(`  kamp alanları: ${SEED_CAMPSITES.length}`)
  return byName
}

async function seedReviewsAndStays(users: Record<UserKey, string>, campsites: Map<string, string>) {
  for (const r of SEED_REVIEWS) {
    const campsiteId = campsites.get(r.campsiteName)
    if (!campsiteId) throw new Error(`Kamp bulunamadı: ${r.campsiteName}`)
    const authorId = users[r.author]
    await prisma.review.upsert({
      where: { campsiteId_authorId: { campsiteId, authorId } },
      update: {},
      create: {
        campsiteId, authorId, overall: r.overall, cleanliness: r.cleanliness, quiet: r.quiet, safety: r.safety,
        scenery: r.scenery, access: r.access, body: r.body, visitedOn: new Date(r.visitedOn), stayType: r.stayType,
      },
    })
    await prisma.campsiteStay.upsert({
      where: { campsiteId_userId: { campsiteId, userId: authorId } },
      update: {},
      create: { campsiteId, userId: authorId, stayedOn: new Date(r.visitedOn) },
    })
  }

  // Denormalize sayaçlar: seed kamplarının tamamı için kaynaktan yeniden hesaplanır.
  for (const id of campsites.values()) {
    const reviews = await prisma.review.findMany({ where: { campsiteId: id, status: "PUBLISHED" } })
    const avg = (xs: (number | null)[]) => {
      const v = xs.filter((x): x is number => x !== null)
      return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null
    }
    await prisma.campsite.update({
      where: { id },
      data: {
        ratingCount: reviews.length,
        reviewCount: reviews.length,
        ratingAvg: avg(reviews.map((r) => r.overall)) ?? 0,
        subRatingAvgs: reviews.length
          ? {
              cleanliness: avg(reviews.map((r) => r.cleanliness)),
              quiet: avg(reviews.map((r) => r.quiet)),
              safety: avg(reviews.map((r) => r.safety)),
              scenery: avg(reviews.map((r) => r.scenery)),
              access: avg(reviews.map((r) => r.access)),
            }
          : undefined,
        stayCount: await prisma.campsiteStay.count({ where: { campsiteId: id } }),
      },
    })
  }
  console.log(`  yorumlar: ${SEED_REVIEWS.length}`)
}

async function seedForumCategories(): Promise<Map<string, string>> {
  const categoryIds = new Map<string, string>()
  for (const c of SEED_FORUM_CATEGORIES) {
    const row = await prisma.forumCategory.upsert({
      where: { slug: c.slug },
      create: { ...c },
      update: { name: c.name, description: c.description, order: c.order },
    })
    categoryIds.set(c.slug, row.id)
  }
  return categoryIds
}

async function seedForum(users: Record<UserKey, string>, campsites: Map<string, string>) {
  const categoryIds = await seedForumCategories()
  let created = 0
  for (const t of SEED_FORUM_TOPICS) {
    const categoryId = categoryIds.get(t.categorySlug)!
    const slug = slugify(t.title)
    const exists = await prisma.forumTopic.findUnique({ where: { categoryId_slug: { categoryId, slug } }, select: { id: true } })
    if (exists) continue
    const base = Date.now() - 1000 * 60 * 60 * 24 * 3
    await prisma.$transaction(async (tx) => {
      const topic = await tx.forumTopic.create({
        data: {
          categoryId,
          authorId: users[t.author],
          title: t.title,
          slug,
          createdAt: new Date(base),
          pinned: t.pinned ?? false,
          campsiteId: t.campsiteName ? campsites.get(t.campsiteName) : undefined,
        },
      })
      let lastId: string | null = null
      let lastAt = new Date(base)
      for (const [i, p] of t.posts.entries()) {
        lastAt = new Date(base + i * 1000 * 60 * 47)
        const post = await tx.forumPost.create({
          data: { topicId: topic.id, authorId: users[p.author], body: p.body, isFirstPost: i === 0, createdAt: lastAt },
        })
        lastId = post.id
      }
      await tx.forumTopic.update({
        where: { id: topic.id },
        data: { postCount: t.posts.length, lastPostAt: lastAt, lastPostId: lastId },
      })
      await tx.topicSubscription.create({ data: { topicId: topic.id, userId: users[t.author] } })
    })
    created++
  }
  console.log(`  forum: ${SEED_FORUM_CATEGORIES.length} kategori, ${created} yeni konu`)
}

async function seedBadges() {
  for (const b of SEED_BADGES) {
    await prisma.badge.upsert({ where: { code: b.code }, create: { ...b }, update: { name: b.name, description: b.description, icon: b.icon } })
  }
  console.log(`  rozetler: ${SEED_BADGES.length}`)
}

async function main() {
  if (process.argv.includes("--temel")) {
    await seedProvinces()
    console.log(`  forum kategorileri: ${(await seedForumCategories()).size}`)
    await seedBadges()
    return console.log("Temel veri tamam (hesap açılmadı).")
  }
  if ((process.env.NODE_ENV === "production" || !isLocalDb) && process.env.SEED_ALLOW_PRODUCTION !== "1") {
    throw new Error(`Seed yalnızca yerel veritabanında çalışır (DATABASE_URL host: "${dbHost() || "?"}"). Admin/üye hesapları oluşturur; bilerek istiyorsan SEED_ALLOW_PRODUCTION=1 ver.`)
  }
  if (DEV_PASSWORD.length < 10) throw new Error("Yerel olmayan veritabanı için SEED_PASSWORD (en az 10 karakter) gerekli.")
  console.log("Seed başlıyor…")
  await seedProvinces()
  const users = await seedUsers()
  const campsites = await seedCampsites(users)
  await seedReviewsAndStays(users, campsites)
  await seedForum(users, campsites)
  await seedBadges()
  console.log("Seed tamam.")
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
