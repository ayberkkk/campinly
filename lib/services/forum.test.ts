/** Entegrasyon testi: seed edilmiş dev DB gerekir (forum kategorileri). Kendi kullanıcı/kamp/konularını oluşturup temizler. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import {
  createPost,
  createTopic,
  deletePost,
  editPost,
  findPublishedPost,
  findPublishedTopic,
  FirstPostHasRepliesError,
  getViewerForumState,
  InvalidQuoteError,
  loadCategories,
  loadLatestTopics,
  loadTopicPage,
  loadTopics,
  loadSearchTopics,
  loadTopicsByProvince,
  loadUnansweredTopics,
  plainExcerpt,
  SelfLikeError,
  setLike,
  setSubscription,
  setTopicFlag,
  TopicLockedError,
  FORUM_PAGE_SIZE,
} from "./forum"

const tag = `fttest-${Date.now()}`
let category = { id: "", slug: "" }
let campsiteId = ""
let baseProvId = ""
const userIds: string[] = []
const topicIds: string[] = []
const [A, B, C] = [0, 1, 2]

beforeAll(async () => {
  const cat = await prisma.forumCategory.findFirstOrThrow({ orderBy: { order: "asc" }, select: { id: true, slug: true } })
  category = cat
  baseProvId = (await prisma.province.create({ data: { name: "Ana Sınama İli", slug: `${tag}-il`, plateCode: 8000 + Math.floor(Math.random() * 900) } })).id
  campsiteId = (await prisma.campsite.create({ data: { slug: tag, name: tag, kind: "CAMP_SITE", status: "PUBLISHED", source: "USER", fee: "UNKNOWN", provinceId: baseProvId } })).id
  for (const n of ["a", "b", "c"]) {
    const u = await prisma.user.create({ data: { email: `${tag}-${n}@test.local`, username: `ft${Date.now().toString(36)}${n}`, displayName: `Test ${n}`, emailVerified: new Date() } })
    userIds.push(u.id)
  }
})

afterAll(async () => {
  await prisma.notification.deleteMany({ where: { userId: { in: userIds } } })
  await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } })
  await prisma.forumTopic.deleteMany({ where: { authorId: { in: userIds } } })
  await prisma.campsite.deleteMany({ where: { id: campsiteId } })
  await prisma.province.deleteMany({ where: { id: baseProvId } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
  await prisma.$disconnect()
})

const body = "Bu, test için yazılmış yeterince uzun bir gövde metnidir."

async function newTopic(title: string, userId = userIds[A], extra: { campsiteId?: string } = {}) {
  const t = await createTopic(userId, { category, title, body, ...extra })
  topicIds.push(t.topicId)
  return t
}

describe("konu açılış tarihi", () => {
  it("topic.createdAt ilk gönderinin tarihidir (konu satırı tutarsız olsa bile)", async () => {
    const t = await newTopic(`${tag} acilis`)
    await prisma.forumTopic.update({ where: { id: t.topicId }, data: { createdAt: new Date("2020-01-01T00:00:00Z") } })
    const first = await prisma.forumPost.findFirstOrThrow({ where: { topicId: t.topicId }, orderBy: { createdAt: "asc" } })
    const page = await loadTopicPage(category.slug, t.slug, 1)
    expect(page?.topic.createdAt).toBe(first.createdAt.toISOString())
  })
})

describe("konu açma", () => {
  it("slug çakışmasında -2, -3 ekler; ilk gönderi, takip ve sayaçlar kurulur", async () => {
    const title = `Kabak Koyu önerisi ${tag}`
    const t1 = await newTopic(title)
    const t2 = await newTopic(title)
    const t3 = await newTopic(title, userIds[B])
    expect(t2.slug).toBe(`${t1.slug}-2`)
    expect(t3.slug).toBe(`${t1.slug}-3`)
    const row = await prisma.forumTopic.findUniqueOrThrow({ where: { id: t1.topicId } })
    expect(row).toMatchObject({ postCount: 1, lastPostId: t1.postId, pinned: false, locked: false, status: "PUBLISHED" })
    expect(await prisma.forumPost.findUniqueOrThrow({ where: { id: t1.postId } })).toMatchObject({ isFirstPost: true })
    expect(await prisma.topicSubscription.count({ where: { topicId: t1.topicId, userId: userIds[A] } })).toBe(1)
  })

  it("eşzamanlı aynı başlık: ikisi de farklı slug ile açılır", async () => {
    const title = `Eşzamanlı konu başlığı ${tag}`
    const res = await Promise.all([newTopic(title), newTopic(title, userIds[B]), newTopic(title, userIds[C])])
    expect(new Set(res.map((r) => r.slug)).size).toBe(3)
  })

  it("başlık düzenlenince slug değişmez", async () => {
    const t = await newTopic(`Eski başlık ${tag}`)
    const ref = (await findPublishedPost(t.postId))!
    await editPost(ref, { body: "Düzenlenmiş ve yeterince uzun gövde metni.", title: `Yeni başlık ${tag}` })
    const row = await prisma.forumTopic.findUniqueOrThrow({ where: { id: t.topicId } })
    expect(row.title).toBe(`Yeni başlık ${tag}`)
    expect(row.slug).toBe(t.slug)
    expect((await prisma.forumPost.findUniqueOrThrow({ where: { id: t.postId } })).editedAt).not.toBeNull()
  })
})

describe("yanıt, sayaçlar ve bildirimler", () => {
  it("postCount/lastPost yeniden hesaplanır; takipçilere TOPIC_REPLY, alıntılanana yalnızca QUOTE", async () => {
    const t = await newTopic(`Bildirim testi ${tag}`) // A takipçi
    await setSubscription(userIds[B], t.topicId, true) // B takipçi
    // C yazar: A ve B takipçi → ikisi de TOPIC_REPLY
    const r1 = await createPost(userIds[C], { topicId: t.topicId, body: "Birinci yanıt" })
    expect(r1.postCount).toBe(2)
    const notesOf = (userId: string) => prisma.notification.findMany({ where: { userId, payload: { path: ["topicId"], equals: t.topicId } }, orderBy: { createdAt: "asc" } })
    expect((await notesOf(userIds[A])).map((n) => n.type)).toEqual(["TOPIC_REPLY"])
    expect((await notesOf(userIds[B])).map((n) => n.type)).toEqual(["TOPIC_REPLY"])
    expect(await notesOf(userIds[C])).toHaveLength(0)
    expect(await prisma.topicSubscription.count({ where: { topicId: t.topicId, userId: userIds[C] } })).toBe(1)

    // C, B'nin (takipçi) iletisini alıntılar: B yalnızca QUOTE alır
    const rb = await createPost(userIds[B], { topicId: t.topicId, body: "B'nin iletisi" })
    const before = (await notesOf(userIds[B])).length
    const r2 = await createPost(userIds[C], { topicId: t.topicId, body: "Alıntılı yanıt", quotedPostId: rb.postId })
    const bNotes = await notesOf(userIds[B])
    expect(bNotes).toHaveLength(before + 1)
    expect(bNotes.at(-1)).toMatchObject({ type: "QUOTE", payload: { topicId: t.topicId, postId: r2.postId, categorySlug: category.slug, topicSlug: t.slug, fromUserId: userIds[C] } })
    expect((await notesOf(userIds[A])).at(-1)?.type).toBe("TOPIC_REPLY")

    // Kendi iletisini alıntılayan kendine bildirim almaz
    const own = await prisma.notification.count({ where: { userId: userIds[C] } })
    await createPost(userIds[C], { topicId: t.topicId, body: "Kendime", quotedPostId: r2.postId })
    expect(await prisma.notification.count({ where: { userId: userIds[C] } })).toBe(own)

    const row = await prisma.forumTopic.findUniqueOrThrow({ where: { id: t.topicId } })
    expect(row.postCount).toBe(5)
    const last = await prisma.forumPost.findFirstOrThrow({ where: { topicId: t.topicId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] })
    expect(row.lastPostId).toBe(last.id)
    expect(row.lastPostAt.getTime()).toBe(last.createdAt.getTime())
  })

  it("alıntı aynı konudaki yayındaki iletiye olmalı", async () => {
    const t1 = await newTopic(`Alıntı konusu bir ${tag}`)
    const t2 = await newTopic(`Alıntı konusu iki ${tag}`)
    await expect(createPost(userIds[B], { topicId: t2.topicId, body: "yanıt", quotedPostId: t1.postId })).rejects.toBeInstanceOf(InvalidQuoteError)
    const mid = await createPost(userIds[B], { topicId: t2.topicId, body: "silinecek" })
    await deletePost((await findPublishedPost(mid.postId))!, { id: userIds[B], isModerator: false })
    await expect(createPost(userIds[C], { topicId: t2.topicId, body: "yanıt", quotedPostId: mid.postId })).rejects.toBeInstanceOf(InvalidQuoteError)
    await expect(createPost(userIds[C], { topicId: t2.topicId, body: "yanıt", quotedPostId: "yok-boyle-bir-id" })).rejects.toBeInstanceOf(InvalidQuoteError)
  })

  it("kilitli konuya yalnızca allowLocked (moderatör) yazar", async () => {
    const t = await newTopic(`Kilit testi ${tag}`)
    expect((await setTopicFlag(userIds[C], t.topicId, "locked", true)).changed).toBe(true)
    expect((await setTopicFlag(userIds[C], t.topicId, "locked", true)).changed).toBe(false)
    await expect(createPost(userIds[B], { topicId: t.topicId, body: "yanıt" })).rejects.toBeInstanceOf(TopicLockedError)
    await expect(createPost(userIds[C], { topicId: t.topicId, body: "mod yanıtı", allowLocked: true })).resolves.toBeTruthy()
    await setTopicFlag(userIds[C], t.topicId, "locked", false)
    await expect(createPost(userIds[B], { topicId: t.topicId, body: "yanıt" })).resolves.toBeTruthy()
    expect(await prisma.auditLog.count({ where: { targetId: t.topicId, action: { in: ["forum_topic.lock", "forum_topic.unlock"] } } })).toBe(2)
  })
})

describe("silme", () => {
  it("yanıt silinince sayaçlar yeniden hesaplanır; moderatör silerse AuditLog", async () => {
    const t = await newTopic(`Silme testi ${tag}`)
    const r1 = await createPost(userIds[B], { topicId: t.topicId, body: "ilk yanıt" })
    const r2 = await createPost(userIds[B], { topicId: t.topicId, body: "ikinci yanıt" })
    const res = await deletePost((await findPublishedPost(r2.postId))!, { id: userIds[C], isModerator: true })
    expect(res.topicDeleted).toBe(false)
    const row = await prisma.forumTopic.findUniqueOrThrow({ where: { id: t.topicId } })
    expect(row.postCount).toBe(2)
    expect(row.lastPostId).toBe(r1.postId)
    expect(await prisma.auditLog.count({ where: { action: "forum_post.delete", targetId: r2.postId, actorId: userIds[C] } })).toBe(1)
    expect(await findPublishedPost(r2.postId)).toBeNull()
    // sahibi silince denetim kaydı yok
    await deletePost((await findPublishedPost(r1.postId))!, { id: userIds[B], isModerator: false })
    expect(await prisma.auditLog.count({ where: { targetId: r1.postId } })).toBe(0)
  })

  it("ilk gönderi: üye yanıt varken silemez, yanıt yokken konu da silinir; moderatör her zaman", async () => {
    const t = await newTopic(`İlk ileti silme ${tag}`)
    const reply = await createPost(userIds[B], { topicId: t.topicId, body: "yanıt" })
    const first = (await findPublishedPost(t.postId))!
    expect(first.isFirstPost).toBe(true)
    await expect(deletePost(first, { id: userIds[A], isModerator: false })).rejects.toBeInstanceOf(FirstPostHasRepliesError)
    await deletePost((await findPublishedPost(reply.postId))!, { id: userIds[B], isModerator: false })
    expect(await deletePost(first, { id: userIds[A], isModerator: false })).toEqual({ topicDeleted: true })
    expect((await prisma.forumTopic.findUniqueOrThrow({ where: { id: t.topicId } })).status).toBe("DELETED")
    expect(await findPublishedTopic(t.topicId)).toBeNull()

    const t2 = await newTopic(`Moderatör silme ${tag}`)
    await createPost(userIds[B], { topicId: t2.topicId, body: "yanıt" })
    expect(await deletePost((await findPublishedPost(t2.postId))!, { id: userIds[C], isModerator: true })).toEqual({ topicDeleted: true })
    expect(await prisma.auditLog.count({ where: { action: "forum_topic.delete", targetId: t2.topicId, actorId: userIds[C] } })).toBe(1)
  })
})

describe("beğeni", () => {
  it("eşzamanlı beğeniler sayacı bozmaz; kendi iletisi beğenilemez", async () => {
    const t = await newTopic(`Beğeni testi ${tag}`)
    const post = (await findPublishedPost(t.postId))!
    await expect(setLike(userIds[A], post, true)).rejects.toBeInstanceOf(SelfLikeError)
    expect(await setLike(userIds[B], post, true)).toBe(1)
    expect(await setLike(userIds[B], post, true)).toBe(1)
    expect(await setLike(userIds[C], post, true)).toBe(2)
    // Eşzamanlı ama sonucu sıradan bağımsız: her kullanıcı için tek yönlü istekler (B kaldırır, C tekrar beğenir).
    await Promise.all([setLike(userIds[B], post, false), setLike(userIds[C], post, true), setLike(userIds[B], post, false), setLike(userIds[C], post, true)])
    const row = await prisma.forumPost.findUniqueOrThrow({ where: { id: t.postId } })
    expect(row.likeCount).toBe(await prisma.forumPostLike.count({ where: { postId: t.postId } }))
    expect(row.likeCount).toBe(1)
    const state = await getViewerForumState(userIds[C], t.topicId, [t.postId, "yok"])
    expect([...state.liked]).toEqual([t.postId])
    expect(state.subscribed).toBe(false)
    expect((await getViewerForumState(userIds[A], t.topicId, [])).subscribed).toBe(true)
  })
})

describe("okuma (yalnızca PUBLISHED)", () => {
  it("konu sayfası: eskiden yeniye, alıntı/silinmiş alıntı, kamp etiketi, sayfalama", async () => {
    const t = await newTopic(`Okuma testi ${tag}`, userIds[A], { campsiteId })
    const q = await createPost(userIds[B], { topicId: t.topicId, body: "**Kalın** [bağlantı](https://example.com) ve metin" })
    const r = await createPost(userIds[C], { topicId: t.topicId, body: "Alıntılıyorum", quotedPostId: q.postId })
    const page = (await loadTopicPage(category.slug, t.slug, 1))!
    expect(page.topic).toMatchObject({ id: t.topicId, replyCount: 2, postCount: 3, campsite: { slug: tag, name: tag }, categorySlug: category.slug })
    expect(page.posts.map((p) => p.id)).toEqual([t.postId, q.postId, r.postId])
    expect(page.totalPosts).toBe(3)
    expect(page.posts[2].quoted).toEqual({ id: q.postId, author: expect.objectContaining({ displayName: "Test b" }), excerpt: "Kalın bağlantı ve metin" })
    // Alıntılanan silinince "kaldırıldı"
    await deletePost((await findPublishedPost(q.postId))!, { id: userIds[B], isModerator: false })
    const again = (await loadTopicPage(category.slug, t.slug, 9))!
    expect(again.page).toBe(1)
    expect(again.posts.map((p) => p.id)).toEqual([t.postId, r.postId])
    expect(again.posts[1].quoted).toEqual({ id: q.postId, removed: true })
    // Gizli konu görünmez
    await prisma.forumTopic.update({ where: { id: t.topicId }, data: { status: "HIDDEN" } })
    expect(await loadTopicPage(category.slug, t.slug, 1)).toBeNull()
    expect((await loadTopics(category.slug, 1)).items.some((i) => i.id === t.topicId)).toBe(false)
    expect((await loadLatestTopics(50)).some((i) => i.id === t.topicId)).toBe(false)
    // Kamp alanı yayından düşünce etiket gizlenir
    await prisma.forumTopic.update({ where: { id: t.topicId }, data: { status: "PUBLISHED" } })
    await prisma.campsite.update({ where: { id: campsiteId }, data: { status: "HIDDEN" } })
    expect((await loadTopicPage(category.slug, t.slug, 1))!.topic.campsite).toBeNull()
    await prisma.campsite.update({ where: { id: campsiteId }, data: { status: "PUBLISHED" } })
  })

  it("liste: sabitlenmiş önce, sonra lastPostAt azalan; sayfa 20; kategori sayacı", async () => {
    const cat = await prisma.forumCategory.create({ data: { slug: `${tag}-cat`, name: tag, order: 9999 } })
    try {
      const mk = (title: string) => createTopic(userIds[A], { category: { id: cat.id, slug: cat.slug }, title, body })
      const old = await mk(`Eski konu numara bir ${tag}`)
      const pinned = await mk(`Sabit konu numara iki ${tag}`)
      const fresh = await mk(`Yeni konu numara üç ${tag}`)
      await prisma.forumTopic.update({ where: { id: old.topicId }, data: { lastPostAt: new Date("2020-01-01") } })
      await setTopicFlag(userIds[C], pinned.topicId, "pinned", true)
      await prisma.forumTopic.update({ where: { id: pinned.topicId }, data: { lastPostAt: new Date("2021-01-01") } })
      const list = await loadTopics(cat.slug, 1)
      expect(list.items.map((i) => i.id)).toEqual([pinned.topicId, fresh.topicId, old.topicId])
      expect(list).toMatchObject({ total: 3, page: 1, pageSize: 20 })
      for (let i = 0; i < 20; i++) await mk(`Dolgu konusu numara ${i + 1} ${tag}`)
      const p2 = await loadTopics(cat.slug, 2)
      expect(p2.items).toHaveLength(3)
      expect(p2.page).toBe(2)
      expect((await loadTopics(cat.slug, 99)).page).toBe(2)
      const entry = (await loadCategories()).find((c) => c.slug === cat.slug)!
      expect(entry.topicCount).toBe(23)
      expect(entry.lastTopic).not.toBeNull()
    } finally {
      await prisma.forumTopic.deleteMany({ where: { categoryId: cat.id } })
      await prisma.forumCategory.delete({ where: { id: cat.id } })
    }
  })
})

describe("plainExcerpt", () => {
  it("markdown işaretlerini temizler ve ~200 karakterde keser", () => {
    expect(plainExcerpt("# Başlık\n\n> alıntı **kalın** `kod` ![r](http://x/y.png)\n- madde")).toBe("Başlık alıntı kalın kod r madde")
    const long = plainExcerpt("a".repeat(500))
    expect(long.length).toBe(201)
    expect(long.endsWith("…")).toBe(true)
  })
})

describe("liste özeti, ilk ileti, yanıtsız, il, arama", () => {
  const provSlug = `ftp-${Date.now().toString(36)}`
  let provId = ""
  let provCampId = ""

  beforeAll(async () => {
    provId = (await prisma.province.create({ data: { name: "Sınama İli", slug: provSlug, plateCode: 9000 + Math.floor(Math.random() * 900) } })).id
    provCampId = (await prisma.campsite.create({ data: { slug: `${tag}-pc`, name: `${tag} pc`, kind: "CAMP_SITE", status: "PUBLISHED", source: "USER", fee: "UNKNOWN", provinceId: provId } })).id
  })
  afterAll(async () => {
    await prisma.forumTopic.deleteMany({ where: { campsiteId: provCampId } })
    await prisma.campsite.deleteMany({ where: { id: provCampId } })
    await prisma.province.deleteMany({ where: { id: provId } })
  })

  it("excerpt ilk iletiden (~150 karakter) gelir; campsite il bilgisi taşır; topic page firstPost verir", async () => {
    const t = await createTopic(userIds[A], { category, title: `Özet testi ${tag}`, body: `**Kalın** ${"uzun ".repeat(80)}`, campsiteId: provCampId })
    topicIds.push(t.topicId)
    const { items } = await loadTopics(category.slug, 1)
    const it = items.find((i) => i.id === t.topicId)!
    expect(it.excerpt.startsWith("Kalın uzun")).toBe(true)
    expect(it.excerpt.length).toBeLessThanOrEqual(151)
    expect(it.campsite).toEqual({ slug: `${tag}-pc`, name: `${tag} pc`, province: { slug: provSlug, name: "Sınama İli" } })
    const p1 = await loadTopicPage(category.slug, t.slug, 1)
    expect(p1?.firstPost).toMatchObject({ id: t.postId, likeCount: 0, editedAt: null })
    expect(p1?.topic.excerpt).toBe(it.excerpt)
    // Sonraki sayfada da firstPost gelir.
    for (let n = 0; n < FORUM_PAGE_SIZE; n++) await prisma.forumPost.create({ data: { topicId: t.topicId, authorId: userIds[B], body: `y${n}` } })
    await prisma.forumTopic.update({ where: { id: t.topicId }, data: { postCount: FORUM_PAGE_SIZE + 1 } })
    const p2 = await loadTopicPage(category.slug, t.slug, 2)
    expect(p2?.page).toBe(2)
    expect(p2?.firstPost?.id).toBe(t.postId)
    // Düzenleme sonrası editedAt dolar.
    await editPost((await findPublishedPost(t.postId))!, { body: "Düzenlenmiş gövde metni yeterince uzun." })
    expect((await loadTopicPage(category.slug, t.slug, 1))?.firstPost?.editedAt).not.toBeNull()
  })

  it("loadUnansweredTopics: yanıtsız, kilitsiz, sabitsiz, yayında; yanıt gelince düşer", async () => {
    const open = await newTopic(`Yanıtsız ${tag}`)
    const replied = await newTopic(`Yanıtlı ${tag}`)
    const locked = await newTopic(`Kilitli ${tag}`)
    const pinned = await newTopic(`Sabit ${tag}`)
    await createPost(userIds[B], { topicId: replied.topicId, body: "yanıt" })
    await prisma.forumTopic.update({ where: { id: locked.topicId }, data: { locked: true } })
    await prisma.forumTopic.update({ where: { id: pinned.topicId }, data: { pinned: true } })
    const ids = (await loadUnansweredTopics(50)).map((t) => t.id)
    expect(ids).toContain(open.topicId)
    for (const x of [replied, locked, pinned]) expect(ids).not.toContain(x.topicId)
    // en yeni önce
    const own = (await loadUnansweredTopics(50)).filter((t) => t.title.endsWith(tag))
    expect(own.map((t) => t.createdAt)).toEqual([...own.map((t) => t.createdAt)].sort().reverse())
  })

  it("loadTopicsByProvince: yalnızca yayındaki kampa bağlı konular", async () => {
    const withCamp = await createTopic(userIds[A], { category, title: `İl konusu ${tag}`, body, campsiteId: provCampId })
    topicIds.push(withCamp.topicId)
    const noCamp = await newTopic(`İlsiz konu ${tag}`)
    const hidden = await createTopic(userIds[A], { category, title: `Gizli il konusu ${tag}`, body, campsiteId: provCampId })
    topicIds.push(hidden.topicId)
    await prisma.forumTopic.update({ where: { id: hidden.topicId }, data: { status: "HIDDEN" } })
    const ids = (await loadTopicsByProvince(provSlug)).map((t) => t.id)
    expect(ids).toContain(withCamp.topicId)
    expect(ids).not.toContain(noCamp.topicId)
    expect(ids).not.toContain(hidden.topicId)
    await prisma.campsite.update({ where: { id: provCampId }, data: { status: "HIDDEN" } })
    expect(await loadTopicsByProvince(provSlug)).toEqual([])
    await prisma.campsite.update({ where: { id: provCampId }, data: { status: "PUBLISHED" } })
    expect(await loadTopicsByProvince("yok-boyle-il")).toEqual([])
  })

  it("loadSearchTopics: Türkçe katlama, başlık+gövde, yalnızca yayında, joker kaçışı", async () => {
    const key = `zq${Date.now().toString(36)}`
    const byTitle = await createTopic(userIds[A], { category, title: `Çıralı Şelalesi ${key}`, body })
    const byBody = await createTopic(userIds[A], { category, title: `Başka başlık ${tag} b`, body: `Gövdede ÇADIR ve ${key} geçiyor, yeterince uzun metin.` })
    const hidden = await createTopic(userIds[A], { category, title: `Gizli ${key} konu`, body })
    topicIds.push(byTitle.topicId, byBody.topicId, hidden.topicId)
    await prisma.forumTopic.update({ where: { id: hidden.topicId }, data: { status: "DELETED" } })
    const r = await loadSearchTopics(`CIRALI selalesi ${key}`, 1)
    expect(r.items.map((i) => i.id)).toEqual([byTitle.topicId])
    const r2 = await loadSearchTopics(`çadır ${key}`, 1)
    expect(r2.items.map((i) => i.id)).toEqual([byBody.topicId])
    const r3 = await loadSearchTopics(key, 1)
    expect(r3.total).toBe(2)
    expect(r3.items[0].id).toBe(byTitle.topicId) // başlık eşleşmesi önce
    expect(r3.items.map((i) => i.id)).not.toContain(hidden.topicId)
    // joker kaçışı: "%" her şeyi eşlemez, "_" tek karakter joker değildir
    expect((await loadSearchTopics("%%", 1)).total).toBe(0)
    expect((await loadSearchTopics(`${key.slice(0, 3)}_${key.slice(4)}`, 1)).total).toBe(0)
    // SQL enjeksiyonu denemesi yalnızca düz metindir
    expect((await loadSearchTopics("'; DROP TABLE \"ForumTopic\"; --", 1)).total).toBe(0)
    expect(await loadSearchTopics("", 1)).toMatchObject({ items: [], total: 0 })
    // sayfa sınırı: aralık dışı sayfa son sayfaya iner
    expect((await loadSearchTopics(key, 99)).page).toBe(1)
  })
})
