import { describe, expect, it } from "vitest"
import { landing } from "@/content/landing"
import { currentValues, DEFAULT_FAQ, defaultValue, FAQ_MAX_ITEMS, LANDING_FIELDS, mergeLanding, normalizeText, parseOverrides, toOverrides, validateLandingInput } from "./landing-fields"

const full = () => currentValues({ values: {}, faq: null })

describe("açılış sayfası CMS kuralları", () => {
  it("her alanın varsayılanı var ve sınırı aşmıyor", () => {
    for (const f of LANDING_FIELDS) {
      const v = defaultValue(f.key)
      expect(v, f.key).not.toBe("")
      expect(v.length, f.key).toBeLessThanOrEqual(f.max)
    }
    expect(new Set(LANDING_FIELDS.map((f) => f.key)).size).toBe(LANDING_FIELDS.length)
  })

  it("varsayılan içerik geçerli ve hiç fark üretmez", () => {
    const v = validateLandingInput(full())
    expect(v.ok).toBe(true)
    if (v.ok) expect(toOverrides(v.data)).toEqual({ values: {}, faq: null })
  })

  it("boş, uzun ve vurgu kuralına uymayan alanlar hata verir", () => {
    const input = full()
    input.values["hero.lead"] = "   "
    input.values["meta.title"] = "x".repeat(71)
    input.values["hero.accent"] = "başka bir şey"
    const v = validateLandingInput(input)
    expect(v.ok).toBe(false)
    if (!v.ok) {
      expect(Object.keys(v.errors).sort()).toEqual(["hero.accent", "hero.lead", "meta.title"])
    }
  })

  it("SSS: boş soru/cevap, yinelenen soru ve üst sınır", () => {
    const input = full()
    input.faq = [{ q: "Aynı?", a: "Evet" }, { q: "aynı?", a: "Hayır" }, { q: "", a: "" }]
    const v = validateLandingInput(input)
    expect(v.ok).toBe(false)
    if (!v.ok) expect(Object.keys(v.errors).sort()).toEqual(["faq.1.q", "faq.2.a", "faq.2.q"])
    input.faq = Array.from({ length: FAQ_MAX_ITEMS + 1 }, (_, i) => ({ q: `S${i}`, a: "C" }))
    const w = validateLandingInput(input)
    expect(!w.ok && w.errors.faq).toBeTruthy()
  })

  it("yalnızca farklar saklanır; birleştirme varsayılanı değiştirmez", () => {
    const input = full()
    input.values["hero.title"] = "Yeni başlık burada."
    input.values["hero.accent"] = "burada."
    input.faq = [{ q: "Tek soru?", a: "Tek cevap." }]
    const v = validateLandingInput(input)
    expect(v.ok).toBe(true)
    if (!v.ok) return
    const o = toOverrides(v.data)
    expect(o.values).toEqual({ "hero.title": "Yeni başlık burada.", "hero.accent": "burada." })
    const merged = mergeLanding(o)
    expect(merged.hero.title).toBe("Yeni başlık burada.")
    expect(merged.faq.items).toEqual([{ q: "Tek soru?", a: "Tek cevap." }])
    expect(landing.hero.title).toBe(defaultValue("hero.title"))
    expect(landing.faq.items.length).toBe(DEFAULT_FAQ.length)
  })

  it("bozuk kayıt savunmalı okunur", () => {
    const o = parseOverrides({ values: { "hero.title": "Başlık", "bilinmeyen.alan": "x", "hero.lead": 5, "meta.title": "x".repeat(500) }, faq: [{ q: "S", a: "C" }, { q: 1 }, "x"] })
    // Vurgu başlığın sonu değil: başlık da vurgu da varsayılana döner.
    expect(o.values).toEqual({})
    expect(o.faq).toEqual([{ q: "S", a: "C" }])
    expect(parseOverrides(null)).toEqual({ values: {}, faq: null })
    // Tümü bozuk liste varsayılana döner; kasıtlı boş liste korunur.
    expect(parseOverrides({ faq: [{ q: 1 }] }).faq).toBeNull()
    expect(parseOverrides({ faq: [] }).faq).toEqual([])
  })

  it("metin normalleştirme", () => {
    expect(normalizeText("  a\r\nb  ", false)).toBe("a b")
    expect(normalizeText("a\n\n\n\nb", true)).toBe("a\n\nb")
    expect(normalizeText("a\u0007b", false)).toBe("ab")
  })
})
