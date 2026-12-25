import { describe, expect, it } from "vitest"
import { containsLink, parseVisitMonth, reviewSchema } from "./review"

const base = { overall: "4", body: "Zemin düz, tuvaletler temizdi, gece çok sessizdi.", visitedOn: "2026-07", stayType: "TENT" }

describe("reviewSchema", () => {
  it("geçerli yorumu kabul eder; boş alt puanlar undefined olur", () => {
    const r = reviewSchema.safeParse({ ...base, cleanliness: "5", quiet: "" })
    expect(r.success).toBe(true)
    if (r.success) {
      expect(r.data.overall).toBe(4)
      expect(r.data.cleanliness).toBe(5)
      expect(r.data.quiet).toBeUndefined()
    }
  })
  it("puan aralığı ve zorunlu alanları denetler", () => {
    expect(reviewSchema.safeParse({ ...base, overall: "6" }).success).toBe(false)
    expect(reviewSchema.safeParse({ ...base, overall: "0" }).success).toBe(false)
    expect(reviewSchema.safeParse({ ...base, overall: "" }).success).toBe(false)
    expect(reviewSchema.safeParse({ ...base, stayType: "TANK" }).success).toBe(false)
  })
  it("boş metin (yalnızca puan) geçerlidir; puan, ay ve kalış türü yine zorunlu", () => {
    for (const body of ["", "   ", "\r\n \n"]) {
      const r = reviewSchema.safeParse({ ...base, body })
      expect(r.success && r.data.body).toBe("")
    }
    expect(reviewSchema.safeParse({ ...base, body: "", overall: "" }).success).toBe(false)
    expect(reviewSchema.safeParse({ ...base, body: "", visitedOn: "" }).success).toBe(false)
    expect(reviewSchema.safeParse({ ...base, body: "", stayType: "" }).success).toBe(false)
  })
  it("yorum yazıldıysa uzunluğu 20-2000", () => {
    expect(reviewSchema.safeParse({ ...base, body: "çok kısa" }).success).toBe(false)
    expect(reviewSchema.safeParse({ ...base, body: "a".repeat(2001) }).success).toBe(false)
    expect(reviewSchema.safeParse({ ...base, body: "  " + "a".repeat(20) + "  " }).success).toBe(true)
  })
})

describe("parseVisitMonth", () => {
  const now = new Date("2026-12-09T10:00:00Z")
  it("ayın 1'i (UTC) döner", () => {
    expect(parseVisitMonth("2026-07", now)?.toISOString()).toBe("2026-07-01T00:00:00.000Z")
  })
  it("gelecek ayı ve 10 yıldan eskiyi reddeder", () => {
    expect(parseVisitMonth("2027-01", now)).toBeNull()
    expect(parseVisitMonth("2026-12", now)).not.toBeNull()
    expect(parseVisitMonth("2015-12", now)).toBeNull()
    expect(parseVisitMonth("2026-13", now)).toBeNull()
    expect(parseVisitMonth("temmuz", now)).toBeNull()
  })
})

describe("containsLink", () => {
  it("bağlantıları yakalar", () => {
    expect(containsLink("bak https://x.com")).toBe(true)
    expect(containsLink("www.kamp.com.tr")).toBe(true)
    expect(containsLink("kamp.com'a bak")).toBe(true)
  })
  it("normal metni geçirir", () => {
    expect(containsLink("Zemin düz, 3.5 km sonra sağda. Duş sıcak sulu.")).toBe(false)
  })
})
