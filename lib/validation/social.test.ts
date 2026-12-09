import { describe, expect, it } from "vitest"
import { replySchema, reportSchema } from "./social"

const id = "cmabcdefghij1234567890xyz"

describe("reportSchema", () => {
  it("geçerli şikâyeti kabul eder, notu kırpar", () => {
    expect(reportSchema.parse({ targetType: "REVIEW", targetId: id, reason: "SPAM", note: "  reklam  " })).toMatchObject({ note: "reklam" })
  })
  it("'Başka bir sebep' için açıklama ister", () => {
    const r = reportSchema.safeParse({ targetType: "REVIEW_REPLY", targetId: id, reason: "DIGER" })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0].path).toEqual(["note"])
  })
  it("forum konusu ve iletisi hedef olabilir", () => {
    expect(reportSchema.safeParse({ targetType: "FORUM_TOPIC", targetId: id, reason: "SPAM" }).success).toBe(true)
    expect(reportSchema.safeParse({ targetType: "FORUM_POST", targetId: id, reason: "SPAM" }).success).toBe(true)
  })
  it("bilinmeyen hedef ve sebebi reddeder", () => {
    expect(reportSchema.safeParse({ targetType: "USER", targetId: id, reason: "SPAM" }).success).toBe(false)
    expect(reportSchema.safeParse({ targetType: "REVIEW", targetId: id, reason: "KÖTÜ" }).success).toBe(false)
    expect(reportSchema.safeParse({ targetType: "REVIEW", targetId: "../x", reason: "SPAM" }).success).toBe(false)
  })
})

describe("replySchema", () => {
  it("boş ve çok uzun yanıtı reddeder", () => {
    expect(replySchema.safeParse({ body: "   " }).success).toBe(false)
    expect(replySchema.safeParse({ body: "x".repeat(1001) }).success).toBe(false)
    expect(replySchema.parse({ body: " Katılıyorum. " }).body).toBe("Katılıyorum.")
  })
})
