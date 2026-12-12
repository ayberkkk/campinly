import { describe, expect, it } from "vitest"
import { BIO_MAX, isReservedDisplayName, parsePrefs, profileSchema } from "./profile"

const ok = { displayName: "Ayşe K.", bio: "", equipment: [] as string[] }

describe("profileSchema", () => {
  it("geçerli girdiyi kabul eder ve boşlukları toparlar", () => {
    const r = profileSchema.parse({ displayName: "  Ayşe   Yılmaz ", bio: " Merhaba\r\n\r\n\r\n\r\nDünya ", equipment: ["TENT", "TENT", "CAR"] })
    expect(r).toEqual({ displayName: "Ayşe Yılmaz", bio: "Merhaba\n\nDünya", equipment: ["TENT", "CAR"] })
  })
  it("görünen ad 2–40", () => {
    expect(profileSchema.safeParse({ ...ok, displayName: "A" }).success).toBe(false)
    expect(profileSchema.safeParse({ ...ok, displayName: "A".repeat(41) }).success).toBe(false)
    expect(profileSchema.safeParse({ ...ok, displayName: "Ab" }).success).toBe(true)
    expect(profileSchema.safeParse({ ...ok, displayName: "A".repeat(40) }).success).toBe(true)
  })
  it("görünmez/yön karakterlerini reddeder", () => {
    expect(profileSchema.safeParse({ ...ok, displayName: "Ay\u202Ee" }).success).toBe(false)
    expect(profileSchema.safeParse({ ...ok, displayName: "Ay\u200Bşe" }).success).toBe(false)
    expect(profileSchema.safeParse({ ...ok, bio: "a\u0000b" }).success).toBe(false)
  })
  it("bio en çok 300", () => {
    expect(profileSchema.safeParse({ ...ok, bio: "x".repeat(BIO_MAX) }).success).toBe(true)
    expect(profileSchema.safeParse({ ...ok, bio: "x".repeat(BIO_MAX + 1) }).success).toBe(false)
  })
  it("bilinmeyen ekipmanı reddeder; bio yoksa boş", () => {
    expect(profileSchema.safeParse({ ...ok, equipment: ["BOAT"] }).success).toBe(false)
    expect(profileSchema.parse({ displayName: "Ayşe", equipment: [] }).bio).toBe("")
  })
})

describe("ayrılmış görünen adlar", () => {
  it.each(["Campinly", "ADMIN", "Yönetici", "YONETICI", "Moderatör", "moderator", "Destek", "Silinmiş Üye", "silinmis uye", "Campinly Destek", "Ali (Admin)", "c-a-m"])("%s", (n) => {
    expect(isReservedDisplayName(n)).toBe(n !== "c-a-m")
  })
  it("tam kelime: benzer ama farklı adlar serbest", () => {
    for (const n of ["Administrator Ali", "Destekçi", "Campinlyci", "Ayşe"]) expect(isReservedDisplayName(n)).toBe(false)
  })
  it.each(["silinmis-x", "Silinmis_abc123", "SİLİNMİŞ-uye", "silinmiş üye 2", "silinmis"])("silinmiş üye işareti reddedilir: %s", (n) => {
    expect(isReservedDisplayName(n)).toBe(true)
    const r = profileSchema.safeParse({ ...ok, displayName: n })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0].message).toBe("Bu görünen ad kullanılamaz.")
  })
  it("silinmis ile başlayan ama farklı kelime serbest", () => {
    expect(isReservedDisplayName("Silinmisoglu")).toBe(false)
  })
  it("şemada reddedilir", () => {
    const r = profileSchema.safeParse({ ...ok, displayName: "CAMPİNLY Destek" })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0].message).toBe("Bu görünen ad kullanılamaz.")
  })
})

describe("parsePrefs", () => {
  it("işaretsiz kutu false, işaretli true", () => {
    const fd = new FormData()
    fd.set("notifyInAppTopicReply", "on")
    fd.set("notifyEmailReviewReply", "on")
    fd.set("notifyEmailTopicReply", "evet") // yalnızca "on" sayılır
    expect(parsePrefs(fd)).toEqual({ notifyInAppTopicReply: true, notifyEmailTopicReply: false, notifyInAppReviewReply: false, notifyEmailReviewReply: true })
  })
})
