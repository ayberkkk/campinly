/** loadFeaturedCamps testleri entegrasyon testidir: notlu verisi olan dev DB gerekir. */
import { afterAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { bulletNotes, FEATURED_LIMIT, formatCount, loadFeaturedCamps, numberPossessive, placeFaq, placeDetailSentence, placeMetaDescription, placeSummarySentence, provinceLocative } from "./places"

describe("provinceLocative", () => {
  it.each([
    ["Antalya", "Antalya'da"],
    ["Kars", "Kars'ta"],
    ["Muş", "Muş'ta"],
    ["Ağrı", "Ağrı'da"],
    ["Iğdır", "Iğdır'da"],
    ["Kilis", "Kilis'te"],
    ["Ordu", "Ordu'da"],
    ["Tokat", "Tokat'ta"],
    ["Hakkari", "Hakkari'de"],
    ["Rize", "Rize'de"],
    ["Çorum", "Çorum'da"],
  ])("%s → %s", (name, expected) => {
    expect(provinceLocative(name)).toBe(expected)
  })
})

describe("numberPossessive", () => {
  it.each([
    [312, "'si"],
    [140, "'ı"],
    [54, "'ü"],
    [1, "'i"],
    [3, "'ü"],
    [6, "'sı"],
    [10, "'u"],
    [20, "'si"],
    [100, "'ü"],
    [1000, "'i"],
    [776, "'sı"],
  ])("%i → %s", (n, s) => expect(numberPossessive(n)).toBe(s))
})

describe("placeSummarySentence", () => {
  it("tam örnek cümle", () => {
    expect(placeSummarySentence("Antalya", { total: 776, free: 312, caravan: 140, rated: 54 }, "Antalya'da")).toBe(
      "Antalya'da 776 kayıtlı kamp ve karavan alanı var; 312'si ücretsiz, 140'ı karavana uygun. Puan ortalaması olan 54 alan.",
    )
  })
  it("sayısı 0 olan parça düşer", () => {
    expect(placeSummarySentence("Kars", { total: 12, free: 0, caravan: 2, rated: 0 }, "Kars'ta")).toBe(
      "Kars'ta 12 kayıtlı kamp ve karavan alanı var; 2'si karavana uygun.",
    )
    expect(placeSummarySentence("Kars", { total: 5, free: 0, caravan: 0, rated: 0 }, "Kars'ta")).toBe("Kars'ta 5 kayıtlı kamp ve karavan alanı var.")
  })
  it("boş yerde", () => {
    expect(placeSummarySentence("Kars", { total: 0, free: 0, caravan: 0, rated: 0 }, "Kars'ta")).toBe("Kars'ta henüz kayıtlı kamp ya da karavan alanı yok.")
  })
  it("binlik ayraç", () => {
    expect(formatCount(1234)).toBe("1.234")
  })
})

describe("placeDetailSentence / placeMetaDescription", () => {
  const base = { total: 633, free: 328, caravan: 19, rated: 0 }
  const districts = [{ name: "Marmaris", count: 267 }, { name: "Fethiye", count: 127 }, { name: "Datça", count: 104 }, { name: "Ula", count: 5 }]
  it("tam metin", () =>
    expect(placeDetailSentence({ ...base, sea: 210, forest: 300, shower: 12, power: 20 }, districts)).toBe(
      "Alanların 210'u deniz kıyısında, 300'ü orman içinde. 12 alanda duş, 20 alanda elektrik olduğu kayıtlı. En çok alan Marmaris (267), Fethiye (127) ve Datça (104) ilçelerinde.",
    ))
  it("bilgi yoksa boş; az ilçede ilçe cümlesi yok", () => {
    expect(placeDetailSentence(base)).toBe("")
    expect(placeDetailSentence({ ...base, sea: 0, forest: 1 }, districts.slice(0, 3))).toBe("Alanların 1'i orman içinde.")
  })
  it("açıklama 160 karakteri aşmaz", () => {
    expect(placeMetaDescription("Kars'ta 5 alan var. Fazlası.", "")).toBe("Kars'ta 5 alan var.")
    const out = placeMetaDescription("Kars'ta 5 alan var.", `${"a".repeat(150)}. Kısa.`)
    expect(out).toBe("Kars'ta 5 alan var. Kısa.")
  })
})

afterAll(() => prisma.$disconnect())

describe("bulletNotes", () => {
  it("yalnızca ilk maddeleri alır, kaynak notunu atlar", () => {
    expect(bulletNotes("• Bir.\n• İki.\n• Üç.\n\nBu notları derledik.")).toEqual(["Bir.", "İki."])
    expect(bulletNotes("• Tek.\r\n\r\nBu notları derledik.")).toEqual(["Tek."])
    expect(bulletNotes("Düz açıklama")).toEqual([])
  })
})

describe("placeFaq", () => {
  const base = { total: 10, free: 3, caravan: 2, rated: 0, paid: 1, parks: 4, sea: 0, forest: 0, power: 0, shower: 0 }
  const answer = (items: { q: string; a: string }[], word: string) => items.find((i) => i.q.includes(word))?.a

  it("ücretsiz/ücretli/bilinmiyor sayıları ve tür dağılımı", () => {
    const f = placeFaq("Bolu", base)
    expect(answer(f, "kaç")).toBe("Bolu'da 10 kayıtlı alan var: 6 kamp alanı, 4 karavan alanı. 2 alanda karavana izin olduğu kayıtlı.")
    expect(answer(f, "ücretsiz")).toBe("Evet, 3 alan ücretsiz olarak kayıtlı. 1 alan ücretli. 6 alanın ücret bilgisi bilinmiyor.")
    expect(f).toHaveLength(2)
  })
  it("verisi olmayan soru sorulmaz", () => {
    expect(placeFaq("Bolu", { ...base, total: 0 })).toEqual([])
    expect(placeFaq("Bolu", { ...base, free: 0, paid: 0 })).toHaveLength(1)
    expect(answer(placeFaq("Bolu", { ...base, free: 0 }), "ücretsiz")).toBe("Ücretsiz olarak kayıtlı alan yok. 1 alan ücretli. 9 alanın ücret bilgisi bilinmiyor.")
  })
  it("ilçe, konum ve olanak soruları", () => {
    const f = placeFaq("Bolu", { ...base, sea: 2, shower: 5 }, [{ name: "Mudurnu", count: 6 }, { name: "Gerede", count: 4 }])
    expect(answer(f, "ilçelerde")).toBe("En çok kayıtlı alan Mudurnu (6) ve Gerede (4) ilçelerinde.")
    expect(f.map((i) => i.q)).toContain("Bolu'da deniz kıyısında kamp alanı var mı?")
    expect(f.map((i) => i.q)).toContain("Bolu'da duş olan kamp alanı var mı?")
  })
})

describe("loadFeaturedCamps", () => {
  it("yalnızca o ilin notlu, yayındaki alanlarını döner", async () => {
    const out = await loadFeaturedCamps("antalya")
    expect(out.length).toBeGreaterThan(0)
    expect(out.length).toBeLessThanOrEqual(FEATURED_LIMIT)
    expect(out.every((c) => c.province === "Antalya" && c.notes.length >= 1 && c.notes.length <= 2)).toBe(true)
    const rows = await prisma.campsite.findMany({ where: { slug: { in: out.map((c) => c.slug) } }, select: { status: true, description: true } })
    expect(rows.every((r) => r.status === "PUBLISHED" && r.description?.startsWith("•"))).toBe(true)
  })
  it("geçersiz ya da bilinmeyen slug boş döner", async () => {
    expect(await loadFeaturedCamps("a'; drop table")).toEqual([])
    expect(await loadFeaturedCamps("yok-boyle-il")).toEqual([])
  })
})
