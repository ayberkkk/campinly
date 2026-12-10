/** Entegrasyon testi: dev DB gerekir. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { ForbiddenError } from "@/lib/authz"
import { resolveSlugGate } from "@/lib/campsite-gate"
import { prisma } from "@/lib/db"
import { campsitesInBbox, nearbyCampsites } from "@/lib/geo/campsites"
import { enforceRateLimit, resetRateLimit } from "@/lib/rate-limit"
import { listNotifications } from "@/lib/services/notifications"
import { countOwnSuggestions, createSuggestion, listOwnSuggestions, nearbyForSuggest, SuggestLinkError, SuggestPendingLimitError } from "@/lib/services/suggest"
import { suggestSchema } from "@/lib/validation/suggest"
import { OutsideTurkeyError, SuggestionStateError } from "./errors"
import { approveSuggestion, countPendingSuggestions, listSuggestions, rejectSuggestion } from "./suggestions"
import { actor, cleanup, mkCamp, mkUser } from "./test-helpers"

const userIds: string[] = []
const campIds: string[] = []
let mod: Awaited<ReturnType<typeof mkUser>>
let newbie: Awaited<ReturnType<typeof mkUser>>
let veteran: Awaited<ReturnType<typeof mkUser>>

const form = (over: Record<string, string> = {}) =>
  suggestSchema.parse({
    name: "Çam Altı Kamp Yeri", kind: "CAMP_SITE", lat: "36.55", lng: "30.35", hasWater: "true", hasElectricity: "", hasShower: "false", hasToilet: "",
    petsAllowed: "", tentsAllowed: "true", caravansAllowed: "", nearSea: "", forested: "true", fee: "FREE", feeNote: "", description: "Sakin bir yer.", website: "", phone: "", note: "Gittim, güzel.", ...over,
  })

beforeAll(async () => {
  mod = await mkUser(userIds, "mod", { role: "MODERATOR" })
  newbie = await mkUser(userIds, "nb", { approvedPostCount: 0 })
  veteran = await mkUser(userIds, "vt", { approvedPostCount: 50 })
})

afterAll(async () => {
  await resetRateLimit("campsite:suggest", newbie.id)
  campIds.push(...(await prisma.campsite.findMany({ where: { submittedById: { in: userIds } }, select: { id: true } })).map((c) => c.id))
  await cleanup({ userIds, campIds })
  await prisma.$disconnect()
})

describe("öneri doğrulama", () => {
  it("Türkiye dışı koordinat, kısa ad ve geçersiz web reddedilir; boş üç durumlu = bilinmiyor", () => {
    expect(suggestSchema.safeParse({ ...form(), lat: "10", lng: "10" }).success).toBe(false)
    expect(() => form({ name: "ab" })).toThrow()
    expect(() => form({ website: "javascript:alert(1)" })).toThrow()
    const ok = form({ lat: "36,55" })
    expect(ok).toMatchObject({ lat: 36.55, hasElectricity: null, hasWater: true, hasShower: false, feeNote: null })
  })
})

describe("öneri akışı", () => {
  let sugId = ""
  let sugSlug = ""

  it("PENDING yazılır; hiçbir herkese açık yüzeyde görünmez; slug benzersiz", async () => {
    const s = await createSuggestion(actor(newbie), form())
    sugId = s.id
    sugSlug = s.slug
    const row = await prisma.campsite.findUnique({ where: { id: s.id } })
    expect(row).toMatchObject({ status: "PENDING", source: "USER", submittedById: newbie.id, suggestionNote: "Gittim, güzel.", hasWater: true, hasElectricity: null })
    const s2 = await createSuggestion(actor(newbie), form())
    expect(s2.slug).not.toBe(s.slug)
    campIds.push(s2.id)
    const bbox = { west: 30.3, south: 36.5, east: 30.4, north: 36.6 }
    expect((await campsitesInBbox(bbox)).map((x) => x.id)).not.toContain(s.id)
    expect((await nearbyCampsites(36.55, 30.35, 1)).map((x) => x.id)).not.toContain(s.id)
    expect((await nearbyForSuggest(36.55, 30.35)).map((x) => x.id)).not.toContain(s.id)
    expect(await resolveSlugGate(s.slug)).toEqual({ type: "notFound" })
  })

  it("yeni üye metinde bağlantı koyamaz; deneyimli üye koyabilir", async () => {
    await expect(createSuggestion(actor(newbie), form({ description: "Bak https://ornek.com/kamp" }))).rejects.toBeInstanceOf(SuggestLinkError)
    const v = await createSuggestion(actor(veteran), form({ description: "Bak https://ornek.com/kamp" }))
    campIds.push(v.id)
  })

  it("yeni üye: ad ve web sitesi de reddedilir; bekleyen öneri tavanı 10", async () => {
    await expect(createSuggestion(actor(newbie), form({ website: "https://ornek.com" }))).rejects.toMatchObject({ fields: ["website"] })
    await expect(createSuggestion(actor(newbie), form({ name: "Kamp www.ornek.com" }))).rejects.toBeInstanceOf(SuggestLinkError)
    const user = await mkUser(userIds, "cap", { approvedPostCount: 50 })
    for (let i = 0; i < 10; i++) await createSuggestion(actor(user), form({ name: `Tavan Kamp ${i}` }))
    await expect(createSuggestion(actor(user), form())).rejects.toBeInstanceOf(SuggestPendingLimitError)
  })

  it("Türkiye dışı konum (il bulunamaz) reddedilir", async () => {
    await expect(createSuggestion(actor(veteran), form({ lat: "38", lng: "44.9" })).then(() => createSuggestion(actor(veteran), form({ lat: "35.8", lng: "26" })))).rejects.toBeInstanceOf(OutsideTurkeyError)
  })

  it("rate limit: günde 5 öneri", async () => {
    await resetRateLimit("campsite:suggest", newbie.id)
    for (let i = 0; i < 5; i++) expect((await enforceRateLimit("campsite:suggest", newbie.id)).ok).toBe(true)
    expect((await enforceRateLimit("campsite:suggest", newbie.id)).ok).toBe(false)
  })

  it("kuyruk: yalnızca moderatör görür; bekleyen sayısı", async () => {
    await expect(listSuggestions(actor(newbie))).rejects.toBeInstanceOf(ForbiddenError)
    let found
    const first = await listSuggestions(actor(mod), 1)
    for (let p = 1; p <= first.pageCount && !found; p++) found = (await listSuggestions(actor(mod), p)).items.find((i) => i.id === sugId)
    expect(found).toMatchObject({ name: "Çam Altı Kamp Yeri", submitter: { id: newbie.id } })
    expect(await countPendingSuggestions(actor(mod))).toBeGreaterThanOrEqual(1)
  })

  it("onay: yayına alır, öneren bildirim alır, ikinci onay reddedilir", async () => {
    const before = (await prisma.user.findUnique({ where: { id: newbie.id } }))!.approvedPostCount
    expect(sugSlug).toMatch(/^oneri-/) // bekleyen öneri geçici slug taşır
    const res = await approveSuggestion(actor(mod), { id: sugId })
    sugSlug = res.slug
    expect(res.slug).toMatch(/^cam-alti-kamp-yeri/)
    expect(res.tags).toContain(`campsite:${sugSlug}`)
    expect(await prisma.campsite.findUnique({ where: { id: sugId } })).toMatchObject({ status: "PUBLISHED", slug: sugSlug, reviewedById: mod.id })
    expect((await prisma.user.findUnique({ where: { id: newbie.id } }))!.approvedPostCount).toBe(before + 1)
    const notes = (await listNotifications(newbie.id, 1)).items
    const n = notes.find((i) => i.type === "SUGGESTION_APPROVED")!
    expect(n).toMatchObject({ subject: expect.any(String), href: `/kamp/${sugSlug}` })
    await expect(approveSuggestion(actor(mod), { id: sugId })).rejects.toBeInstanceOf(SuggestionStateError)
    expect((await nearbyCampsites(36.55, 30.35, 1)).map((x) => x.id)).toContain(sugId)
  })

  it("red: gerekçe etiketli bildirim, 'zaten var' mevcut kampa bağlanır; yayınlanmaz", async () => {
    const existing = await mkCamp(campIds, "ex")
    const s = await createSuggestion(actor(veteran), form({ name: "Tekrar Kamp" }))
    campIds.push(s.id)
    await rejectSuggestion(actor(mod), { id: s.id, reason: "DUPLICATE", note: "Aynısı var", duplicateOfId: existing.id })
    expect(await prisma.campsite.findUnique({ where: { id: s.id } })).toMatchObject({ status: "REJECTED", rejectionReason: "DUPLICATE", reviewedById: mod.id, slug: s.slug })
    expect(s.slug).toMatch(/^oneri-/) // reddedilen öneri güzel slug'ı işgal etmez
    const n = (await listNotifications(veteran.id, 1)).items.find((i) => i.type === "SUGGESTION_REJECTED")!
    expect(n).toMatchObject({ message: "Zaten var", subject: "Tekrar Kamp", href: `/kamp/${existing.slug}` })
    expect(await resolveSlugGate(s.slug)).toEqual({ type: "notFound" })
    await expect(rejectSuggestion(actor(mod), { id: s.id, reason: "OTHER" })).rejects.toBeInstanceOf(SuggestionStateError)
    await expect(rejectSuggestion(actor(newbie), { id: s.id, reason: "OTHER" })).rejects.toBeInstanceOf(ForbiddenError)
  })

  it("kendi önerilerim: slug yalnızca yayındakinde, red etiketi, sayı tüm durumları sayar", async () => {
    const own = await listOwnSuggestions(veteran.id)
    expect(own.length).toBeGreaterThan(0)
    for (const o of own) {
      if (o.status === "PUBLISHED") expect(o.slug).not.toBeNull()
      else expect(o.slug).toBeNull()
    }
    expect(own.find((o) => o.status === "REJECTED")).toMatchObject({ rejectReasonLabel: "Zaten var" })
    expect(await countOwnSuggestions(veteran.id)).toBeGreaterThanOrEqual(own.length)
    expect(await listOwnSuggestions(mod.id)).toEqual([])
  })
})
