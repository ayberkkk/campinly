import { describe, expect, it } from "vitest"
import { createPostSchema, createTopicSchema, editPostSchema, parseForumQuery, parsePage, topicFlagSchema } from "./forum"

const id = "cmabcdefghij1234567890xyz"

describe("createTopicSchema", () => {
  const ok = { categorySlug: "genel", title: "  Kabak   Koyu önerisi  ", body: "Hafta sonu için sakin bir yer arıyorum." }
  it("başlığı sadeleştirir, boş kamp slug'ını yok sayar", () => {
    const r = createTopicSchema.parse({ ...ok, campsiteSlug: "" })
    expect(r.title).toBe("Kabak Koyu önerisi")
    expect(r.campsiteSlug).toBeUndefined()
  })
  it("başlık 8-120, ilk gönderi en az 20 karakter", () => {
    expect(createTopicSchema.safeParse({ ...ok, title: "kısa" }).success).toBe(false)
    expect(createTopicSchema.safeParse({ ...ok, title: "x".repeat(121) }).success).toBe(false)
    expect(createTopicSchema.safeParse({ ...ok, body: "çok kısa" }).success).toBe(false)
    expect(createTopicSchema.safeParse({ ...ok, body: "x".repeat(10_001) }).success).toBe(false)
  })
  it("geçersiz slug reddedilir", () => {
    expect(createTopicSchema.safeParse({ ...ok, categorySlug: "../x" }).success).toBe(false)
    expect(createTopicSchema.safeParse({ ...ok, campsiteSlug: "A B" }).success).toBe(false)
  })
})

describe("createPostSchema", () => {
  it("2-10000 karakter, alıntı kimliği isteğe bağlı", () => {
    expect(createPostSchema.parse({ topicId: id, body: " ok ", quotedPostId: "" })).toEqual({ topicId: id, body: "ok", quotedPostId: undefined, photoIds: [] })
    expect(createPostSchema.safeParse({ topicId: id, body: "a" }).success).toBe(false)
    expect(createPostSchema.safeParse({ topicId: id, body: "a".repeat(10_001) }).success).toBe(false)
    expect(createPostSchema.safeParse({ topicId: id, body: "tamam", quotedPostId: "x'; --" }).success).toBe(false)
  })
})

describe("editPostSchema / topicFlagSchema / parsePage", () => {
  it("başlık isteğe bağlı ama verilirse 8+ karakter", () => {
    expect(editPostSchema.parse({ postId: id, body: "merhaba", title: "" }).title).toBeUndefined()
    expect(editPostSchema.safeParse({ postId: id, body: "merhaba", title: "kısa" }).success).toBe(false)
  })
  it("bayrak ve on değeri", () => {
    expect(topicFlagSchema.parse({ topicId: id, flag: "locked", on: "1" }).on).toBe(true)
    expect(topicFlagSchema.parse({ topicId: id, flag: "pinned", on: "0" }).on).toBe(false)
    expect(topicFlagSchema.safeParse({ topicId: id, flag: "hidden", on: "1" }).success).toBe(false)
    expect(topicFlagSchema.safeParse({ topicId: id, flag: "locked", on: "yes" }).success).toBe(false)
  })
  it("sayfa numarası", () => {
    expect(parsePage("3")).toBe(3)
    expect(parsePage("-2")).toBe(1)
    expect(parsePage("abc")).toBe(1)
    expect(parsePage(undefined)).toBe(1)
    expect(parsePage(["4", "5"])).toBe(4)
    expect(parsePage("999999")).toBe(500)
  })
})

describe("parseForumQuery", () => {
  it("kırpar, boşlukları tek boşluğa indirir", () => expect(parseForumQuery("  kabak \n  koyu\t ")).toBe("kabak koyu"))
  it("2 karakterden kısa => boş", () => {
    expect(parseForumQuery("a")).toBe("")
    expect(parseForumQuery("  a  ")).toBe("")
    expect(parseForumQuery("ab")).toBe("ab")
  })
  it("en çok 80 karakter", () => expect(parseForumQuery("a".repeat(200))).toHaveLength(80))
  it("dize olmayan değer => boş; dizide ilk eleman", () => {
    expect(parseForumQuery(undefined)).toBe("")
    expect(parseForumQuery(5)).toBe("")
    expect(parseForumQuery(["çadır", "x"])).toBe("çadır")
  })
  it("kontrol karakterlerini boşluğa çevirir", () => expect(parseForumQuery("ab\u0000cd")).toBe("ab cd"))
})
