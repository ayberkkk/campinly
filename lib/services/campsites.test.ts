/** Entegrasyon testi: seed + OSM içe aktarması yapılmış dev DB gerekir (npm run db:seed; import:boundaries; import:osm). */
import { afterAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { findDuplicateCandidates, setCampsiteLocation } from "@/lib/geo"
import { isUnnamed } from "@/lib/ui/display-name"
import {
  loadCampsiteBySlug,
  getMapPoints,
  getMapPointsSerialized,
  listDistricts,
  listProvincesWithCounts,
  NEARBY_RADIUS_KM,
  parseCampsiteFilters,
  searchCampsites,
} from "./campsites"

afterAll(() => prisma.$disconnect())

const slugs = (r: { items: { slug: string }[] }) => r.items.map((i) => i.slug)

describe("searchCampsites: bbox", () => {
  it("Muğla kutusu Kabak'ı içerir, Olimpos'u içermez", async () => {
    const r = await searchCampsites({ bbox: [28, 36, 29.6, 37.2], pageSize: 60 })
    expect(slugs(r)).toContain("kabak-koyu-kamp-alani")
    expect(slugs(r)).not.toContain("olimpos-kamp-bolgesi")
    expect(r.items.every((i) => i.lat >= 36 && i.lat <= 37.2 && i.lng >= 28 && i.lng <= 29.6)).toBe(true)
    expect(r.total).toBeGreaterThanOrEqual(r.items.length)
  })
  it("boş kutu boş sonuç döner", async () => {
    const r = await searchCampsites({ bbox: [0, 0, 1, 1] })
    expect(r).toMatchObject({ items: [], total: 0, page: 1 })
  })
})

describe("searchCampsites: near + mesafe sıralaması", () => {
  it("varsayılan sıralama mesafe; artan; yarıçap içinde", async () => {
    const r = await searchCampsites({ near: { lat: 36.4, lng: 30.48, radiusKm: 15 }, pageSize: 30 })
    expect(r.items.length).toBeGreaterThan(2)
    const d = r.items.map((i) => i.distanceKm!)
    expect(d.every((x) => typeof x === "number" && x <= 15.05)).toBe(true)
    expect([...d].sort((a, b) => a - b)).toEqual(d)
  })
  it("near yokken distanceKm yok; sort=distance puan sıralamasına düşer", async () => {
    const r = await searchCampsites({ sort: "distance", pageSize: 5 })
    expect(r.items.every((i) => i.distanceKm === undefined)).toBe(true)
  })
  it("varsayılan yarıçap 50 km", async () => {
    const r = await searchCampsites({ near: { lat: 36.4, lng: 30.48 }, pageSize: 60 })
    expect(r.items.every((i) => i.distanceKm! <= 50.05)).toBe(true)
    const wide = await searchCampsites({ near: { lat: 36.4, lng: 30.48, radiusKm: 200 }, pageSize: 60 })
    expect(wide.total).toBeGreaterThan(r.total)
  })
})

describe("searchCampsites: filtreler", () => {
  it("olanak filtreleri VE ile birleşir", async () => {
    const r = await searchCampsites({ amenities: ["water", "shower"], pageSize: 60 })
    expect(r.items.length).toBeGreaterThan(0)
    expect(r.items.every((i) => i.amenities.water === true && i.amenities.shower === true)).toBe(true)
    const all = await searchCampsites({ amenities: ["water", "shower", "electricity", "toilet", "pets", "nearSea", "forested"], pageSize: 60 })
    expect(all.total).toBeLessThanOrEqual(r.total)
    expect(all.items.every((i) => Object.values(i.amenities).every((v) => v === true))).toBe(true)
  })
  it("nearSea / forested hesaplanmış", async () => {
    const sea = await searchCampsites({ amenities: ["nearSea"], pageSize: 1 })
    const forest = await searchCampsites({ amenities: ["forested"], pageSize: 1 })
    expect(sea.total).toBeGreaterThan(0)
    expect(forest.total).toBeGreaterThan(0)
  })
  it("ücret", async () => {
    const free = await searchCampsites({ fee: "free", pageSize: 60 })
    const paid = await searchCampsites({ fee: "paid", pageSize: 60 })
    expect(free.items.length).toBeGreaterThan(0)
    expect(free.items.every((i) => i.fee === "FREE")).toBe(true)
    expect(paid.items.every((i) => i.fee === "PAID")).toBe(true)
  })
  it("çadır / karavan", async () => {
    const t = await searchCampsites({ tents: true, pageSize: 60 })
    const c = await searchCampsites({ caravans: true, pageSize: 60 })
    expect(t.items.every((i) => i.tentsAllowed === true)).toBe(true)
    expect(c.items.length).toBeGreaterThan(0)
    expect(c.items.every((i) => i.caravansAllowed === true)).toBe(true)
  })
  it("minRating yalnızca puanı olanları getirir", async () => {
    const r = await searchCampsites({ minRating: 4, pageSize: 60 })
    expect(r.items.length).toBeGreaterThan(0)
    expect(r.items.every((i) => i.ratingAvg !== null && i.ratingAvg >= 3.95 && i.ratingCount > 0)).toBe(true)
  })
  it("il ve ilçe", async () => {
    const r = await searchCampsites({ il: "mugla", pageSize: 60 })
    expect(r.total).toBeGreaterThan(100)
    expect(r.items.every((i) => i.province?.slug === "mugla")).toBe(true)
    const d = r.items.find((i) => i.district)
    expect(d).toBeDefined()
    const r2 = await searchCampsites({ il: "mugla", ilce: d!.district!.slug, pageSize: 60 })
    expect(r2.total).toBeGreaterThan(0)
    expect(r2.items.every((i) => i.district?.slug === d!.district!.slug)).toBe(true)
  })
  it("URL parametrelerinden gelen filtre çalışır", async () => {
    const f = parseCampsiteFilters({ il: "antalya", ucret: "ucretsiz", olanak: "su", sirala: "ad" })
    const r = await searchCampsites({ ...f, pageSize: 60 })
    expect(r.items.every((i) => i.province?.slug === "antalya" && i.fee === "FREE" && i.amenities.water === true)).toBe(true)
  })
})

describe("searchCampsites: isim araması (Türkçe)", () => {
  it("Kabak", async () => {
    const r = await searchCampsites({ q: "Kabak" })
    expect(slugs(r)).toContain("kabak-koyu-kamp-alani")
    expect(slugs(await searchCampsites({ q: "KABAK" }))).toEqual(slugs(r))
    expect(slugs(await searchCampsites({ q: "kabak koyu" }))).toContain("kabak-koyu-kamp-alani")
  })
  it("Çıralı ~ cirali ~ CIRALI ~ ÇIRALI", async () => {
    const base = slugs(await searchCampsites({ q: "Çıralı" }))
    expect(base).toContain("cirali-sahil-kamp-alani")
    for (const q of ["cirali", "CIRALI", "ÇIRALI", "çıralı"]) expect(slugs(await searchCampsites({ q }))).toEqual(base)
  })
  it("İğneada ~ igneada ~ IĞNEADA", async () => {
    const base = slugs(await searchCampsites({ q: "İğneada" }))
    expect(base.length).toBeGreaterThan(0)
    expect(base.some((s) => s.includes("igneada"))).toBe(true)
    for (const q of ["igneada", "iğneada", "İĞNEADA"]) expect(slugs(await searchCampsites({ q }))).toEqual(base)
  })
  it("tam önek eşleşmesi önce gelir; joker karakterler kaçırılır", async () => {
    const r = await searchCampsites({ q: "kabak" })
    expect(r.items[0].name.toLowerCase().startsWith("kabak")).toBe(true)
    expect((await searchCampsites({ q: "%" })).total).toBe(0)
    expect((await searchCampsites({ q: "_____" })).total).toBe(0)
    expect((await searchCampsites({ q: "'; DROP TABLE \"Campsite\"; --" })).total).toBe(0)
  })
  it("küçük yazım hatası tolere edilir (kelime benzerliği)", async () => {
    expect(slugs(await searchCampsites({ q: "kabbak koyu" }))).toContain("kabak-koyu-kamp-alani")
  })
  it("il ve ilçe adıyla da bulur; adında geçen önce gelir", async () => {
    const il = await searchCampsites({ il: "mugla" })
    const r = await searchCampsites({ q: "MUĞLA" })
    expect(r.total).toBeGreaterThanOrEqual(il.total)
    expect((await searchCampsites({ q: "mugla" })).total).toBe(r.total)
    const d = (await searchCampsites({ il: "mugla", pageSize: 60 })).items.find((i) => i.district)!.district!
    expect((await searchCampsites({ q: d.name, pageSize: 60 })).items.some((i) => i.district?.slug === d.slug)).toBe(true)
    const konya = await searchCampsites({ q: "konya", pageSize: 60 })
    const ilKonya = await searchCampsites({ il: "konya" })
    expect(konya.items.slice(0, Math.min(ilKonya.total, 5)).every((i) => i.province?.slug === "konya")).toBe(true)
    const k = await searchCampsites({ q: "kabak", pageSize: 60 })
    expect(k.items[0].name.toLowerCase().startsWith("kabak")).toBe(true)
  })
})

describe("searchCampsites: sayfalama ve sıralama", () => {
  it("sayfalar örtüşmez; total sabit; pageSize 60 ile sınırlı", async () => {
    const p1 = await searchCampsites({ il: "antalya", pageSize: 10, page: 1 })
    const p2 = await searchCampsites({ il: "antalya", pageSize: 10, page: 2 })
    expect(p1.items).toHaveLength(10)
    expect(p1.total).toBe(p2.total)
    expect(slugs(p1).filter((s) => slugs(p2).includes(s))).toEqual([])
    expect((await searchCampsites({ pageSize: 9999 })).pageSize).toBe(60)
    expect((await searchCampsites({ page: -3 })).page).toBe(1)
  })
  it("ad sıralaması Türkçe katlamayla", async () => {
    const r = await searchCampsites({ sort: "name", il: "izmir", pageSize: 60 })
    // Adsızlar en sonda; adlılar kendi içinde A-Z
    const flags = r.items.map((i) => isUnnamed(i.name))
    expect([...flags].sort((a, b) => Number(a) - Number(b))).toEqual(flags)
    const names = r.items.filter((i) => !isUnnamed(i.name)).map((i) => i.name.toLocaleLowerCase("tr"))
    expect(names.length).toBeGreaterThan(5)
    // Katlanmış ada göre artan (JS tarafı aynı katlamayı yapar)
    const fold = (s: string) => s.replace(/[çÇ]/g, "c").replace(/[ğĞ]/g, "g").replace(/[ıİI]/g, "i").replace(/[öÖ]/g, "o").replace(/[şŞ]/g, "s").replace(/[üÜ]/g, "u").toLowerCase()
    const folded = names.map(fold)
    expect([...folded].sort()).toEqual(folded)
  })
  it("yorum sıralaması azalan", async () => {
    const r = await searchCampsites({ sort: "reviews", pageSize: 20 })
    const c = r.items.map((i) => i.reviewCount)
    expect([...c].sort((a, b) => b - a)).toEqual(c)
  })
  it("liste öğesi şekli", async () => {
    const r = await searchCampsites({ q: "Kabak Koyu Kamp", pageSize: 1 })
    const i = r.items[0]
    expect(i).toMatchObject({ slug: "kabak-koyu-kamp-alani", kind: "CAMP_SITE", fee: "PAID", province: { slug: "mugla" } })
    expect(Object.keys(i.amenities).sort()).toEqual(["electricity", "forested", "nearSea", "pets", "shower", "toilet", "water"])
    expect(i.coverPhotoUrl).toBeNull()
  })
})

describe("getMapPoints", () => {
  it("yalnızca PUBLISHED, hafif özellikler", async () => {
    const fc = await getMapPoints()
    const [{ n }] = await prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*) n FROM "Campsite" WHERE "status" = 'PUBLISHED' AND "location" IS NOT NULL`
    expect(fc.features).toHaveLength(Number(n))
    const f = fc.features[0]
    expect(Object.keys(f.properties).sort()).toEqual(["fee", "id", "kind", "name", "rating", "slug"])
    expect(f.geometry.type).toBe("Point")
    const [lng, lat] = f.geometry.coordinates
    expect(lng).toBeGreaterThan(25)
    expect(lat).toBeGreaterThan(35)
  })
})

describe("listProvincesWithCounts / listDistricts", () => {
  it("81 il, sayıya göre azalan", async () => {
    const r = await listProvincesWithCounts()
    expect(r).toHaveLength(81)
    expect(r[0].count).toBeGreaterThanOrEqual(r[1].count)
    expect(r.find((p) => p.slug === "antalya")!.count).toBeGreaterThan(100)
    expect(r.find((p) => p.slug === "antalya")!.plateCode).toBe(7)
  })
  it("ilçeler", async () => {
    const r = await listDistricts("mugla")
    expect(r.length).toBeGreaterThan(10)
    expect(r.some((d) => d.slug === "fethiye")).toBe(true)
    expect(await listDistricts("yok-boyle-il")).toEqual([])
  })
})

describe("loadCampsiteBySlug", () => {
  it("bulundu: detay alanları", async () => {
    const r = await loadCampsiteBySlug("kabak-koyu-kamp-alani")
    expect(r.type).toBe("found")
    if (r.type !== "found") return
    const c = r.campsite
    expect(c.name).toBe("Kabak Koyu Kamp Alanı")
    expect(c.source).toBe("USER")
    expect(c.osmUrl).toBeNull()
    expect(c.ratingHistogram).toHaveLength(5)
    expect(c.ratingHistogram.reduce((a, b) => a + b, 0)).toBe(c.ratingCount)
    expect(c.recentReviews.length).toBeLessThanOrEqual(10)
    expect(c.nearby.length).toBeLessThanOrEqual(6)
    expect(c.nearby.every((n) => n.id !== c.id && n.distanceKm! <= NEARBY_RADIUS_KM + 0.05)).toBe(true)
    expect(typeof c.updatedAt).toBe("string")
    expect(c.photos).toEqual([])
  })
  it("OSM kaydında osmUrl", async () => {
    const r = await loadCampsiteBySlug("cirali-camping")
    expect(r.type).toBe("found")
    if (r.type === "found") expect(r.campsite.osmUrl).toMatch(/^https:\/\/www\.openstreetmap\.org\/(node|way|relation)\/\d+$/)
  })
  it("bilinmeyen ve geçersiz slug -> notFound", async () => {
    expect(await loadCampsiteBySlug("yok-boyle-bir-kamp")).toEqual({ type: "notFound" })
    expect(await loadCampsiteBySlug("../../etc/passwd")).toEqual({ type: "notFound" })
    expect(await loadCampsiteBySlug("")).toEqual({ type: "notFound" })
  })
  it("redirect: CampsiteRedirect ve MERGED kayıt", async () => {
    const target = await prisma.campsite.findUniqueOrThrow({ where: { slug: "kabak-koyu-kamp-alani" }, select: { id: true } })
    const merged = await prisma.campsite.create({ data: { slug: "test-merged-kamp", name: "Birleştirilmiş", source: "USER", status: "MERGED", mergedIntoId: target.id, lockedFields: [] } })
    await prisma.campsiteRedirect.create({ data: { oldSlug: "test-eski-slug", campsiteId: target.id } })
    await prisma.campsiteRedirect.create({ data: { oldSlug: "test-eski-slug-zincir", campsiteId: merged.id } })
    try {
      expect(await loadCampsiteBySlug("test-eski-slug")).toEqual({ type: "redirect", slug: "kabak-koyu-kamp-alani" })
      expect(await loadCampsiteBySlug("test-merged-kamp")).toEqual({ type: "redirect", slug: "kabak-koyu-kamp-alani" })
      // yönlendirme eski MERGED kayda işaret ediyorsa zincir takip edilir
      expect(await loadCampsiteBySlug("test-eski-slug-zincir")).toEqual({ type: "redirect", slug: "kabak-koyu-kamp-alani" })
    } finally {
      await prisma.campsiteRedirect.deleteMany({ where: { oldSlug: { in: ["test-eski-slug", "test-eski-slug-zincir"] } } })
      await prisma.campsite.delete({ where: { id: merged.id } })
    }
  })
  it("yayında olmayan kayıt -> notFound", async () => {
    const c = await prisma.campsite.create({ data: { slug: "test-gizli-kamp", name: "Gizli", source: "USER", status: "HIDDEN", lockedFields: [] } })
    try {
      expect(await loadCampsiteBySlug("test-gizli-kamp")).toEqual({ type: "notFound" })
    } finally {
      await prisma.campsite.delete({ where: { id: c.id } })
    }
  })
})

describe("mükerrer aday sorgusu", () => {
  it("200 m içinde + benzer ad (Türkçe karakter katlamalı) bulunur; uzak ve farklı adlı bulunmaz", async () => {
    const mk = (slug: string, name: string) => prisma.campsite.create({ data: { slug, name, source: "USER", status: "PENDING", lockedFields: [] } })
    const a = await mk("test-dup-a", "Çıralı Orman Kampı")
    const b = await mk("test-dup-b", "Cirali Orman Kampi")
    const far = await mk("test-dup-far", "Çıralı Orman Kampı")
    const other = await mk("test-dup-other", "Tamamen Farklı Bir Yer")
    try {
      // Sakin bir nokta: Türkiye dışı kutuda, mevcut kayıtlarla çakışmasın
      await setCampsiteLocation(a.id, { lat: 38.5, lng: 40.5 })
      await setCampsiteLocation(b.id, { lat: 38.5004, lng: 40.5 }) // ~44 m
      await setCampsiteLocation(far.id, { lat: 38.52, lng: 40.5 }) // ~2.2 km
      await setCampsiteLocation(other.id, { lat: 38.5002, lng: 40.5 })
      const res = await findDuplicateCandidates({ onlyIds: [a.id] })
      const pairs = res.map((r) => [r.aSlug, r.bSlug].sort().join("|"))
      expect(pairs).toContain("test-dup-a|test-dup-b")
      expect(pairs.some((p) => p.includes("test-dup-far"))).toBe(false)
      expect(pairs.some((p) => p.includes("test-dup-other"))).toBe(false)
      const hit = res.find((r) => r.aSlug.includes("dup-a") || r.bSlug.includes("dup-a"))!
      expect(hit.distanceM).toBeLessThanOrEqual(200)
      expect(hit.similarity).toBeGreaterThan(0.4)
      // yarıçap küçülünce kaybolur
      expect((await findDuplicateCandidates({ onlyIds: [a.id], radiusM: 10 })).length).toBe(0)
    } finally {
      await prisma.campsite.deleteMany({ where: { id: { in: [a.id, b.id, far.id, other.id] } } })
    }
  })
})

describe("fotoğraflar: kapak çözümleme (coverPhotoId > en yeni üye fotoğrafı)", () => {
  it("liste, harita noktası ve detayda tutarlı; CHECK kısıtı", async () => {
    const user = await prisma.user.findFirstOrThrow({ where: { username: "kampci_ayse" }, select: { id: true } })
    const camp = await prisma.campsite.create({
      data: { slug: "zzfoto-testkamp", name: "Zzfoto Testkamp", source: "OFFICIAL", status: "PUBLISHED", lockedFields: [], photoCount: 2 },
    })
    await setCampsiteLocation(camp.id, { lat: 38.6, lng: 40.6 })
    const variants = (k: string) => ({ "320": `t/${k}-320.webp`, "800": `t/${k}-800.webp`, "1600": `t/${k}-1600.webp` })
    await prisma.photo.create({ data: { source: "USER", uploaderId: user.id, campsiteId: camp.id, storageKey: "t/u-1600.webp", variants: variants("u"), width: 1600, height: 900 } })
    const offPhoto = await prisma.photo.create({
      data: { source: "OFFICIAL", campsiteId: camp.id, storageKey: "t/o-1600.webp", variants: variants("o"), width: 1600, height: 1000, credit: "Test Kurumu", license: "CC BY 4.0" },
    })
    try {
      // kapak seçilmemiş: üye fotoğrafı
      let r = await searchCampsites({ q: "Zzfoto" })
      expect(r.items[0].coverPhotoUrl).toMatch(/t\/u-800\.webp$/)
      // kapak = resmî
      await prisma.campsite.update({ where: { id: camp.id }, data: { coverPhotoId: offPhoto.id } })
      r = await searchCampsites({ q: "Zzfoto" })
      expect(r.items[0].coverPhotoUrl).toMatch(/t\/o-800\.webp$/)
      const pts = await getMapPoints({ q: "Zzfoto" })
      expect(pts.features).toHaveLength(1)
      expect(pts.features[0].properties.cover).toMatch(/t\/o-320\.webp$/)
      const d = await loadCampsiteBySlug("zzfoto-testkamp")
      expect(d.type).toBe("found")
      if (d.type === "found") {
        expect(d.campsite.coverPhotoUrl).toMatch(/o-800\.webp$/)
        expect(d.campsite.photos.map((p) => [p.source, p.isCover])).toEqual([["OFFICIAL", true], ["USER", false]])
        expect(d.campsite.photos[0]).toMatchObject({ credit: "Test Kurumu", license: "CC BY 4.0" })
        expect(d.campsite.photos[0].url).toMatch(/o-1600\.webp$/)
        expect(d.campsite.photos[0].thumbUrl).toMatch(/o-320\.webp$/)
        expect(d.campsite.photos[1].credit).toBeNull()
      }
      // yayında olmayan fotoğraf kapak olamaz
      await prisma.photo.update({ where: { id: offPhoto.id }, data: { status: "HIDDEN" } })
      r = await searchCampsites({ q: "Zzfoto" })
      expect(r.items[0].coverPhotoUrl).toMatch(/t\/u-800\.webp$/)
      // DB CHECK: source=USER ise yükleyen zorunlu
      await expect(prisma.photo.create({ data: { source: "USER", campsiteId: camp.id, storageKey: "x", variants: {}, width: 1, height: 1 } })).rejects.toThrow()
    } finally {
      await prisma.campsite.update({ where: { id: camp.id }, data: { coverPhotoId: null } })
      await prisma.photo.deleteMany({ where: { campsiteId: camp.id } })
      await prisma.campsite.delete({ where: { id: camp.id } })
    }
  })
})

describe("getMapPoints: filtreler (/api/campsites ile aynı)", () => {
  it("il + ücret + olanak filtresi sonuç kümesini daraltır; near önbelleklenmez", async () => {
    const all = await getMapPoints()
    const f = await getMapPoints({ il: "antalya", fee: "free", amenities: ["nearSea"] })
    expect(f.features.length).toBeGreaterThan(0)
    expect(f.features.length).toBeLessThan(all.features.length)
    expect(f.features.every((x) => x.properties.fee === "FREE")).toBe(true)
    const listTotal = (await searchCampsites({ il: "antalya", fee: "free", amenities: ["nearSea"], pageSize: 1 })).total
    expect(f.features.length).toBe(Math.min(listTotal, 5000))
    const near = await getMapPoints({ near: { lat: 36.4, lng: 30.48, radiusKm: 5 } })
    expect(near.features.length).toBeGreaterThan(0)
    expect(near.features.length).toBeLessThan(all.features.length)
  })
  it("hazır serileştirilmiş gövde ETag içerir", async () => {
    const s = await getMapPointsSerialized({ il: "mugla" })
    expect(s.etag).toMatch(/^W\/"/)
    expect(JSON.parse(s.text).features).toHaveLength(s.count)
  })
})
