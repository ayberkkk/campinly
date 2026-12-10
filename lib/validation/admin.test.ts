import { describe, expect, it } from "vitest"
import {
  approvePhotosSchema,
  BULK_MAX,
  closeReportsSchema,
  deleteUserSchema,
  moderateContentSchema,
  rejectPhotosSchema,
  setRoleSchema,
  suspendUserSchema,
  warnUserSchema,
} from "./admin"

const id = "cm0abcdefghij1234567890ab"

describe("yönetim doğrulamaları", () => {
  it("moderasyon: tür/işlem/kimlik; gerekçe kırpılır, boşsa undefined", () => {
    const ok = moderateContentSchema.safeParse({ targetType: "REVIEW", targetId: id, op: "hide", reason: "  spam  " })
    expect(ok.success && ok.data.reason).toBe("spam")
    expect(moderateContentSchema.parse({ targetType: "PHOTO", targetId: id, op: "delete", reason: "  " }).reason).toBeUndefined()
    expect(moderateContentSchema.safeParse({ targetType: "REVIEW", targetId: id, op: "yok" }).success).toBe(false)
    expect(moderateContentSchema.safeParse({ targetType: "ADMIN", targetId: id, op: "hide" }).success).toBe(false)
    expect(moderateContentSchema.safeParse({ targetType: "REVIEW", targetId: "../x'; DROP", op: "hide" }).success).toBe(false)
    expect(moderateContentSchema.safeParse({ targetType: "REVIEW", targetId: id, op: "hide", reason: "x".repeat(501) }).success).toBe(false)
    expect(closeReportsSchema.safeParse({ targetType: "USER", targetId: id }).success).toBe(true)
  })

  it("uyarı 10–500, askı gerekçesi zorunlu ve süre listesi", () => {
    expect(warnUserSchema.safeParse({ userId: id, message: "kısa" }).success).toBe(false)
    expect(warnUserSchema.safeParse({ userId: id, message: "x".repeat(501) }).success).toBe(false)
    expect(warnUserSchema.safeParse({ userId: id, message: "  yeterince uzun bir uyarı  " }).success).toBe(true)
    expect(suspendUserSchema.safeParse({ userId: id, duration: "7d", reason: "" }).success).toBe(false)
    expect(suspendUserSchema.safeParse({ userId: id, duration: "2d", reason: "gerekçe var" }).success).toBe(false)
    expect(suspendUserSchema.safeParse({ userId: id, duration: "forever", reason: "gerekçe var" }).success).toBe(true)
  })

  it("rol ve hesap silme", () => {
    expect(setRoleSchema.safeParse({ userId: id, role: "SUPERUSER" }).success).toBe(false)
    expect(setRoleSchema.safeParse({ userId: id, role: "MODERATOR" }).success).toBe(true)
    expect(deleteUserSchema.parse({ userId: id, confirmUsername: " ayse " }).contentMode).toBe("anonymize")
    expect(deleteUserSchema.safeParse({ userId: id, confirmUsername: "" }).success).toBe(false)
    expect(deleteUserSchema.safeParse({ userId: id, confirmUsername: "a", contentMode: "burn" }).success).toBe(false)
  })

  it("toplu fotoğraf: en çok 50, tekrarlar kaldırılır, en az 1; red gerekçesi", () => {
    expect(approvePhotosSchema.safeParse({ ids: [] }).success).toBe(false)
    expect(approvePhotosSchema.parse({ ids: [id, id] }).ids).toEqual([id])
    const many = Array.from({ length: BULK_MAX + 1 }, (_, i) => `cm0abcdefghij12345678${String(i).padStart(4, "0")}`)
    expect(approvePhotosSchema.safeParse({ ids: many }).success).toBe(false)
    expect(approvePhotosSchema.safeParse({ ids: many.slice(0, BULK_MAX) }).success).toBe(true)
    expect(rejectPhotosSchema.safeParse({ ids: [id], reason: "OFF_TOPIC" }).success).toBe(true)
    expect(rejectPhotosSchema.safeParse({ ids: [id], reason: "BORED" }).success).toBe(false)
    expect(rejectPhotosSchema.safeParse({ ids: [id] }).success).toBe(false)
  })
})
