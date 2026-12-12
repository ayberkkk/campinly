/** Entegrasyon testi: dev DB + MinIO (docker compose) gerekir. Kendi verisini oluşturup temizler. */
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { clearForumGateCache, resolveForumGate } from "@/lib/forum-gate"
import { deleteCategory, getAdminTopic, listAdminTopics, moveTopic, saveCategory } from "@/lib/services/admin/forum"
import { moderateContent } from "@/lib/services/admin/moderation"
import { approvePhotos, listPendingPhotos, rejectPhotos } from "@/lib/services/admin/photos-review"
import { actor, cleanup, mkUser, run, type TestUser } from "@/lib/services/admin/test-helpers"
import { listNotifications } from "@/lib/services/notifications"
import { publicUrl } from "@/lib/storage/url"
import { createPost, createTopic, deletePost, editPost, findPublishedPost, loadLatestTopics, loadTopicPage } from "./forum"
import { deleteOwnDraft, listOwnPostPhotos, PostPhotoError, sweepStaleDrafts, uploadPostPhotoDraft } from "./forum-photos"
import { MAX_PHOTOS_PER_POST } from "./photo-limits"

const userIds: string[] = []
const catIds: string[] = []
let fresh: TestUser, trusted: TestUser, mod: TestUser, admin: TestUser
let catA: { id: string; slug: string }, catB: { id: string; slug: string }
let image: Buffer

const keyExists = async (key: string) => (await fetch(publicUrl(key), { method: "HEAD" })).ok
const draft = (u: TestUser) => uploadPostPhotoDraft(u.id, image)
const keyOf = async (id: string) => (await prisma.photo.findUniqueOrThrow({ where: { id }, select: { storageKey: true } })).storageKey
const topic = (u: TestUser, title: string, photoIds: string[] = []) => createTopic(u.id, { category: catA, title, body: "Deneme için yeterince uzun bir ilk ileti.", photoIds })

beforeAll(async () => {
  image = await sharp({ create: { width: 900, height: 600, channels: 3, background: { r: 40, g: 120, b: 80 } } }).jpeg().toBuffer()
  fresh = await mkUser(userIds, "fpnew")
  trusted = await mkUser(userIds, "fpold", { approvedPostCount: 10 })
  mod = await mkUser(userIds, "fpmod", { role: "MODERATOR" })
  admin = await mkUser(userIds, "fpadm", { role: "ADMIN" })
  for (const k of ["a", "b"]) {
    const c = await prisma.forumCategory.create({ data: { slug: `fp-${run}-${k}`, name: `FP ${run} ${k}`, order: 900 }, select: { id: true, slug: true } })
    catIds.push(c.id)
    if (k === "a") catA = c
    else catB = c
  }
})

afterAll(async () => {
  const left = await prisma.photo.findMany({ where: { uploaderId: { in: userIds } }, select: { id: true } })
  if (left.length) await prisma.photo.deleteMany({ where: { id: { in: left.map((p) => p.id) } } })
  await prisma.forumTopic.deleteMany({ where: { categoryId: { in: catIds } } })
  await cleanup({ userIds, campIds: [] })
  await prisma.forumCategory.deleteMany({ where: { OR: [{ id: { in: catIds } }, { slug: { startsWith: `fp-${run}` } }] } })
  await prisma.$disconnect()
})

describe("forum fotoğrafları", () => {
  it("onaylı üye: taslak ileti kaydedilince yayına girer, konu kartında görünür", async () => {
    const [p1, p2] = [await draft(trusted), await draft(trusted)]
    const before = await prisma.photo.findUniqueOrThrow({ where: { id: p1.id } })
    expect(before).toMatchObject({ status: "PENDING", forumPostId: null })
    const t = await topic(trusted, `Fotolu konu ${run}`, [p1.id, p2.id])
    const page = await loadTopicPage(catA.slug, t.slug, 1)
    expect(page!.posts[0].photos.map((p) => p.id)).toEqual([p1.id, p2.id])
    expect(page!.firstPost!.photos).toHaveLength(2)
    expect((await loadLatestTopics(50)).find((x) => x.id === t.topicId)!.cover).toMatchObject({ count: 2 })
  })

  it("yeni üye: fotoğraf herkese görünmez, kendisi ve kuyruk görür; taslak kuyruğa girmez; onay yayınlar", async () => {
    const loose = await draft(fresh)
    const p = await draft(fresh)
    const t = await topic(fresh, `Yeni üye konusu ${run}`, [p.id])
    expect((await loadTopicPage(catA.slug, t.slug, 1))!.posts[0].photos).toEqual([])
    expect((await listOwnPostPhotos(fresh.id, [t.postId])).get(t.postId)).toMatchObject([{ id: p.id, pending: true }])
    expect((await listOwnPostPhotos(trusted.id, [t.postId])).size).toBe(0)

    const queued: { id: string; topic: { title: string } | null }[] = []
    for (let n = 1, pages = 1; n <= pages; n++) {
      const q = await listPendingPhotos(actor(mod), n)
      pages = q.pageCount
      queued.push(...q.items)
    }
    expect(queued.find((x) => x.id === p.id)?.topic?.title).toBe(`Yeni üye konusu ${run}`)
    expect(queued.some((x) => x.id === loose.id)).toBe(false)

    const res = await approvePhotos(actor(mod), [p.id])
    expect(res.tags).toContain(`forum:topic:${t.topicId}`)
    expect((await loadTopicPage(catA.slug, t.slug, 1))!.posts[0].photos).toHaveLength(1)
    expect((await approvePhotos(actor(mod), [loose.id])).skipped).toEqual([{ id: loose.id, reason: "not_found" }])
    await deleteOwnDraft(fresh.id, loose.id)
  })

  it("red: bildirim konuya bağlanır, depo temizlenir", async () => {
    const u = await mkUser(userIds, "fprej")
    const p = await draft(u)
    const key = await keyOf(p.id)
    const t = await topic(u, `Reddedilecek ${run}`, [p.id])
    await rejectPhotos(actor(mod), [p.id], "OFF_TOPIC")
    expect(await keyExists(key)).toBe(false)
    const n = (await listNotifications(u.id, 1)).items.find((i) => i.type === "PHOTO_REJECTED")
    expect(n).toMatchObject({ subject: `Reddedilecek ${run}`, href: `/forum/${catA.slug}/${t.slug}` })
  })

  it("başkasının taslağı, bağlı fotoğraf ve fazla fotoğraf reddedilir; ileti de yazılmaz", async () => {
    const others = await draft(fresh)
    const t = await topic(trusted, `Güvenlik konusu ${run}`)
    await expect(createPost(trusted.id, { topicId: t.topicId, body: "deneme", photoIds: [others.id] })).rejects.toBeInstanceOf(PostPhotoError)
    expect(await prisma.forumPost.count({ where: { topicId: t.topicId } })).toBe(1)
    const mine = await draft(trusted)
    await createPost(trusted.id, { topicId: t.topicId, body: "fotoğraflı", photoIds: [mine.id] })
    await expect(createPost(trusted.id, { topicId: t.topicId, body: "tekrar", photoIds: [mine.id] })).rejects.toBeInstanceOf(PostPhotoError)
    const many = Array.from({ length: MAX_PHOTOS_PER_POST + 1 }, (_, i) => `sahtekimlik${i}`)
    await expect(createPost(trusted.id, { topicId: t.topicId, body: "fazla", photoIds: many })).rejects.toBeInstanceOf(PostPhotoError)
    expect(await deleteOwnDraft(trusted.id, others.id)).toBe(false)
    expect(await deleteOwnDraft(trusted.id, mine.id)).toBe(false) // iletiye bağlı
    expect(await deleteOwnDraft(fresh.id, others.id)).toBe(true)
  })

  it("düzenleme kümeyi eşitler; photoIds yoksa dokunmaz; gizlenen fotoğraf korunur", async () => {
    const [a, b, c] = [await draft(trusted), await draft(trusted), await draft(trusted)]
    const t = await topic(trusted, `Düzenleme konusu ${run}`, [a.id, b.id])
    const ref = (await findPublishedPost(t.postId))!
    await editPost(ref, { body: "Yalnızca metin değişti, fotoğraflar aynı." })
    expect(await prisma.photo.count({ where: { forumPostId: t.postId } })).toBe(2)
    await moderateContent(actor(mod), { targetType: "PHOTO", targetId: b.id, op: "hide" })
    const key = await keyOf(a.id)
    await editPost(ref, { body: "Bir fotoğraf çıktı, biri eklendi.", photoIds: [c.id] })
    expect((await loadTopicPage(catA.slug, t.slug, 1))!.posts[0].photos.map((p) => p.id)).toEqual([c.id])
    expect(await keyExists(key)).toBe(false)
    expect((await prisma.photo.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("HIDDEN")
  })

  it("konu silinince yanıtlardaki fotoğraflar da depodan kalkar", async () => {
    const [a, b] = [await draft(trusted), await draft(mod)]
    const keys = [await keyOf(a.id), await keyOf(b.id)]
    const t = await topic(trusted, `Silinecek konu ${run}`, [a.id])
    await createPost(mod.id, { topicId: t.topicId, body: "yanıt", photoIds: [b.id] })
    await deletePost((await findPublishedPost(t.postId))!, { id: mod.id, isModerator: true })
    for (const k of keys) expect(await keyExists(k)).toBe(false)
    expect(await prisma.photo.count({ where: { id: { in: [a.id, b.id] }, status: "DELETED" } })).toBe(2)
  })

  it("24 saatlik taslak temizlenir, yenisi ve iletiye bağlı olan kalır", async () => {
    const [old, recent, used] = [await draft(trusted), await draft(trusted), await draft(trusted)]
    await topic(trusted, `Temizlik konusu ${run}`, [used.id])
    await prisma.photo.updateMany({ where: { id: { in: [old.id, used.id] } }, data: { createdAt: new Date("2020-01-01") } })
    await sweepStaleDrafts()
    const left = (await prisma.photo.findMany({ where: { id: { in: [old.id, recent.id, used.id] } }, select: { id: true } })).map((p) => p.id)
    expect(left.sort()).toEqual([recent.id, used.id].sort())
  })
})

describe("forum yönetimi", () => {
  it("taşıma: eski adres yenisine yönlenir, art arda taşımada son adrese; slug çakışmasında sonek", async () => {
    const title = `Taşınacak konu ${run}`
    const t = await topic(trusted, title)
    await createTopic(trusted.id, { category: catB, title, body: "Aynı başlık, öteki kategoride duruyor." })
    const res = await moveTopic(actor(mod), { topicId: t.topicId, categorySlug: catB.slug })
    expect(res).toMatchObject({ moved: true, to: `${catB.slug}/${t.slug}-2` })
    clearForumGateCache()
    expect(await resolveForumGate(catA.slug, t.slug)).toEqual({ type: "moved", to: res.to })
    const back = await moveTopic(actor(mod), { topicId: t.topicId, categorySlug: catA.slug })
    clearForumGateCache()
    expect(await resolveForumGate(catB.slug, `${t.slug}-2`)).toEqual({ type: "moved", to: back.to })
    await moderateContent(actor(mod), { targetType: "FORUM_TOPIC", targetId: t.topicId, op: "hide" })
    clearForumGateCache()
    expect(await resolveForumGate(catB.slug, `${t.slug}-2`)).toEqual({ type: "notFound" })
  })

  it("üye taşıyamaz ve listeleyemez; moderatör kategori yönetemez", async () => {
    const t = await topic(trusted, `Yetki konusu ${run}`)
    await expect(moveTopic(actor(trusted), { topicId: t.topicId, categorySlug: catB.slug })).rejects.toThrow()
    await expect(listAdminTopics(actor(trusted), {})).rejects.toThrow()
    await expect(saveCategory(actor(mod), { name: `fp ${run} yasak`, description: "Açıklama metni burada.", order: 1 })).rejects.toThrow()
    await expect(deleteCategory(actor(mod), { id: catB.id })).rejects.toThrow()
  })

  it("kategori: açılır, adı değişince adres kalır, dolu olan ve ayrılmış ad reddedilir, boş olan silinir", async () => {
    const a = actor(admin)
    const name = `fp ${run} yeni`
    const made = await saveCategory(a, { name, description: "Açıklama metni burada.", order: 990 })
    expect(made).toMatchObject({ slug: `fp-${run}-yeni`, created: true })
    const c = await prisma.forumCategory.findUniqueOrThrow({ where: { slug: made.slug } })
    await expect(saveCategory(a, { name: name.toUpperCase(), description: "Açıklama metni burada.", order: 1 })).rejects.toThrow()
    await expect(saveCategory(a, { name: "Ara", description: "Açıklama metni burada.", order: 1 })).rejects.toThrow()
    expect((await saveCategory(a, { id: c.id, name: `${name} ad`, description: "Açıklama metni burada.", order: 991 })).slug).toBe(made.slug)
    await expect(deleteCategory(a, { id: catA.id })).rejects.toThrow()
    await deleteCategory(a, { id: c.id })
    expect(await prisma.forumCategory.findUnique({ where: { id: c.id } })).toBeNull()
  })

  it("liste süzgeçleri ve ayrıntı: gizli konu ve fotoğraf görünür, silinen yalnızca istenince", async () => {
    const p = await draft(trusted)
    const t = await topic(trusted, `Süzgeç konusu ${run}`, [p.id])
    const ids = async (f: Parameters<typeof listAdminTopics>[1]) => (await listAdminTopics(actor(mod), { category: catA.slug, ...f })).items.map((x) => x.id)
    expect(await ids({ state: "photos", q: "Süzgeç" })).toEqual([t.topicId])
    expect(await ids({ q: `@${trusted.username}` })).toContain(t.topicId)
    await moderateContent(actor(mod), { targetType: "FORUM_TOPIC", targetId: t.topicId, op: "hide" })
    expect(await ids({ status: "HIDDEN" })).toContain(t.topicId)
    expect((await getAdminTopic(actor(mod), t.topicId))!.posts[0].photos).toHaveLength(1)
    await moderateContent(actor(mod), { targetType: "FORUM_TOPIC", targetId: t.topicId, op: "delete" })
    expect(await ids({})).not.toContain(t.topicId)
    expect(await ids({ status: "DELETED" })).toContain(t.topicId)
  })
})
