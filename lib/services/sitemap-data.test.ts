import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { loadSitemapEntries } from "./sitemap-data"
import { loadIndexablePlaces } from "./places"
import { mkUser, run } from "./admin/test-helpers"

const userIds: string[] = []
const campIds: string[] = []
let provId = ""
let catId = ""
let emptyCatId = ""
const prov = `sm${run}p`
const dist3 = `sm${run}a`
const dist2 = `sm${run}b`
const urls = { pub: `smk-${run}-pub`, hid: `smk-${run}-hid`, pen: `smk-${run}-pen`, bare: `smk-${run}-bare`, desc: `smk-${run}-desc` }

async function camp(slug: string, status: "PUBLISHED" | "HIDDEN" | "PENDING", districtId: string) {
  const c = await prisma.campsite.create({ data: { slug, name: slug, kind: "CAMP_SITE", status, source: "USER", fee: "UNKNOWN", provinceId: provId, districtId } })
  campIds.push(c.id)
  await prisma.$executeRaw`UPDATE "Campsite" SET "location" = ST_SetSRID(ST_MakePoint(35, 39), 4326)::geography WHERE "id" = ${c.id}`
  return c
}

beforeAll(async () => {
  const u = await mkUser(userIds, "sm")
  const p = await prisma.province.create({ data: { name: "Sınama İli", slug: prov, plateCode: 9000 + Math.floor(Math.random() * 900) } })
  provId = p.id
  const d3 = await prisma.district.create({ data: { provinceId: provId, name: "Üçlü", slug: dist3 } })
  const d2 = await prisma.district.create({ data: { provinceId: provId, name: "İkili", slug: dist2 } })
  await camp(urls.pub, "PUBLISHED", d3.id)
  await camp(`${urls.pub}-2`, "PUBLISHED", d3.id)
  await camp(`${urls.pub}-3`, "PUBLISHED", d3.id)
  for (const [slug, description] of [[urls.bare, null], [urls.desc, "a".repeat(80)]] as const) {
    const c = await camp(slug, "PUBLISHED", d3.id)
    await prisma.campsite.update({ where: { id: c.id }, data: { name: "İsimsiz kamp alanı", description } })
  }
  await camp(urls.hid, "HIDDEN", d3.id)
  await camp(urls.pen, "PENDING", d3.id)
  await camp(`${urls.pub}-x`, "PUBLISHED", d2.id)
  await camp(`${urls.hid}-x`, "PUBLISHED", d2.id)
  const cat = await prisma.forumCategory.create({ data: { slug: `smc-${run}`, name: "Sınama" } })
  catId = cat.id
  emptyCatId = (await prisma.forumCategory.create({ data: { slug: `sme-${run}`, name: "Boş" } })).id
  await prisma.forumTopic.create({ data: { categoryId: emptyCatId, authorId: u.id, title: "Gizli tek", slug: `sme-${run}-t`, status: "HIDDEN" } })
  await prisma.forumTopic.create({ data: { categoryId: catId, authorId: u.id, lastPostAt: new Date("2024-05-05T00:00:00Z"), title: "Yayında", slug: `smt-${run}-pub`, status: "PUBLISHED" } })
  await prisma.forumTopic.create({ data: { categoryId: catId, authorId: u.id, title: "Gizli", slug: `smt-${run}-hid`, status: "HIDDEN" } })
  await prisma.forumTopic.create({ data: { categoryId: catId, authorId: u.id, title: "Silinmiş", slug: `smt-${run}-del`, status: "DELETED" } })
})

afterAll(async () => {
  await prisma.forumTopic.deleteMany({ where: { categoryId: { in: [catId, emptyCatId] } } })
  await prisma.forumCategory.deleteMany({ where: { id: { in: [catId, emptyCatId] } } })
  await prisma.campsite.deleteMany({ where: { id: { in: campIds } } })
  await prisma.district.deleteMany({ where: { provinceId: provId } })
  await prisma.province.deleteMany({ where: { id: provId } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
})

describe("site haritası verisi", () => {
  it("yalnızca PUBLISHED kamp ve konu içerir; profil içermez", async () => {
    const list = (await loadSitemapEntries()).map((e) => e.url)
    expect(list.some((u) => u.endsWith(`/kamp/${urls.pub}`))).toBe(true)
    expect(list.some((u) => u.endsWith(`/kamp/${urls.hid}`))).toBe(false)
    expect(list.some((u) => u.endsWith(`/kamp/${urls.pen}`))).toBe(false)
    expect(list.some((u) => u.endsWith(`/forum/smc-${run}/smt-${run}-pub`))).toBe(true)
    expect(list.some((u) => u.endsWith(`smt-${run}-hid`) || u.endsWith(`smt-${run}-del`))).toBe(false)
    expect(list.some((u) => u.includes("/u/"))).toBe(false)
  })

  it("adsız kamp yalnızca ayırt edici bilgisi varsa girer", async () => {
    const list = (await loadSitemapEntries()).map((e) => e.url)
    expect(list.some((u) => u.endsWith(`/kamp/${urls.bare}`))).toBe(false)
    expect(list.some((u) => u.endsWith(`/kamp/${urls.desc}`))).toBe(true)
  })

  it("kategori: yayında konusu yoksa girmez; lastModified = son konu etkinliği", async () => {
    const entries = await loadSitemapEntries()
    expect(entries.some((e) => e.url.endsWith(`/forum/sme-${run}`))).toBe(false)
    const cat = entries.find((e) => e.url.endsWith(`/forum/smc-${run}`))
    expect(cat?.lastModified?.toISOString()).toBe("2024-05-05T00:00:00.000Z")
  })

  it("indeks eşikleri: il >=1, ilçe >=3 (gizli kamplar sayılmaz)", async () => {
    const pl = await loadIndexablePlaces()
    expect(pl.provinces).toContain(prov)
    expect(pl.districts).toContainEqual({ il: prov, ilce: dist3 })
    // dist2: 1 yayında + 1 gizli = 1 sayılır, eşik altı
    expect(pl.districts.find((d) => d.ilce === dist2)).toBeUndefined()
    const list = (await loadSitemapEntries()).map((e) => e.url)
    expect(list.some((u) => u.endsWith(`/kamp-alanlari/${prov}/${dist3}`))).toBe(true)
    expect(list.some((u) => u.endsWith(`/kamp-alanlari/${prov}/${dist2}`))).toBe(false)
  })
})
