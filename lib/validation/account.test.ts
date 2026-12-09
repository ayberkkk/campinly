import { describe, expect, it } from "vitest"
import { changePasswordSchema, deleteAccountSchema, usernameMatches } from "./account"

const ok = { currentPassword: "Eski-Parola-2026", password: "Yeni-Parola-2026!", passwordConfirm: "Yeni-Parola-2026!" }

describe("changePasswordSchema", () => {
  it("geçerli girdiyi kabul eder", () => {
    expect(changePasswordSchema.safeParse(ok).success).toBe(true)
  })
  it("kısa yeni şifreyi (kayıt kuralı: 10) reddeder", () => {
    const r = changePasswordSchema.safeParse({ ...ok, password: "kisa", passwordConfirm: "kisa" })
    expect(r.success).toBe(false)
  })
  it("tekrar eşleşmezse passwordConfirm'e hata verir", () => {
    const r = changePasswordSchema.safeParse({ ...ok, passwordConfirm: "baska-bir-parola" })
    expect(!r.success && r.error.issues.some((i) => i.path[0] === "passwordConfirm")).toBe(true)
  })
  it("yeni şifre mevcutla aynıysa reddeder", () => {
    const r = changePasswordSchema.safeParse({ currentPassword: "Ayni-Parola-2026", password: "Ayni-Parola-2026", passwordConfirm: "Ayni-Parola-2026" })
    expect(!r.success && r.error.issues.some((i) => i.path[0] === "password")).toBe(true)
  })
  it("mevcut şifre boşsa reddeder; 128 üstü reddedilir", () => {
    expect(changePasswordSchema.safeParse({ ...ok, currentPassword: "" }).success).toBe(false)
    expect(changePasswordSchema.safeParse({ ...ok, password: "a".repeat(129), passwordConfirm: "a".repeat(129) }).success).toBe(false)
  })
})

describe("deleteAccountSchema", () => {
  it("içerik seçeneği zorunlu ve yalnızca anonymize/delete", () => {
    expect(deleteAccountSchema.safeParse({ confirmUsername: "ali", contentMode: "anonymize" }).success).toBe(true)
    expect(deleteAccountSchema.safeParse({ confirmUsername: "ali", contentMode: "delete", password: "x" }).success).toBe(true)
    expect(deleteAccountSchema.safeParse({ confirmUsername: "ali", contentMode: "hepsi" }).success).toBe(false)
    expect(deleteAccountSchema.safeParse({ confirmUsername: "ali" }).success).toBe(false)
  })
  it("kullanıcı adı boş olamaz", () => {
    expect(deleteAccountSchema.safeParse({ confirmUsername: "  ", contentMode: "delete" }).success).toBe(false)
  })
})

describe("usernameMatches", () => {
  it("büyük/küçük harf ve @ önekini yok sayar", () => {
    expect(usernameMatches("  @Ali_99 ", "ali_99")).toBe(true)
    expect(usernameMatches("ali_9", "ali_99")).toBe(false)
  })
})
