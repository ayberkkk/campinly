/** Entegrasyon testi: dev DB + MinIO (docker compose) gerekir. Kendi kamp/kullanıcılarını oluşturup temizler. */
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { publicUrl } from "@/lib/storage/url"
import { MAX_PHOTOS_PER_USER_PER_CAMP } from "./photo-limits"
import { deletePhoto, listOwnPhotos, PhotoLimitError, uploadUserPhoto } from "./photos"

const tag = `phtest-${Date.now()}`
let campsiteId = ""
const userIds: string[] = []

async function jpeg() {
  return sharp({ create: { width: 1200, height: 800, channels: 3, background: { r: 40, g: 120, b: 80 } } }).jpeg().toBuffer()
}
const exists = async (key: string) => (await fetch(publicUrl(key), { method: "HEAD" })).ok

beforeAll(async () => {
  campsiteId = (await prisma.campsite.create({ data: { slug: tag, name: tag, kind: "CAMP_SITE", status: "PUBLISHED", source: "USER", fee: "UNKNOWN" } })).id
  for (const [n, count] of [["new", 0], ["old", 5]] as const) {
    const u = await prisma.user.create({
      data: { email: `${tag}-${n}@test.local`, username: `ph${Date.now().toString(36)}${n}`, displayName: `Test ${n}`, emailVerified: new Date(), approvedPostCount: count },
    })
    userIds.push(u.id)
  }
})

afterAll(async () => {
  const photos = await prisma.photo.findMany({ where: { campsiteId } })
  for (const p of photos) await deletePhoto(p.id)
  await prisma.campsite.deleteMany({ where: { id: campsiteId } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
  await prisma.$disconnect()
})

describe("photos servisi", () => {
  it("yeni üyenin fotoğrafı PENDING olur, sayaç artmaz; dosyalar depoda", async () => {
    const r = await uploadUserPhoto({ campsiteId, userId: userIds[0], input: await jpeg(), caption: "  Sabah   manzarası " })
    expect(r.status).toBe("PENDING")
    const c = await prisma.campsite.findUniqueOrThrow({ where: { id: campsiteId } })
    expect(c.photoCount).toBe(0)
    const own = await listOwnPhotos(campsiteId, userIds[0])
    expect(own).toHaveLength(1)
    expect(own[0].caption).toBe("Sabah manzarası")
    expect(own[0].status).toBe("PENDING")
    const p = await prisma.photo.findUniqueOrThrow({ where: { id: r.id } })
    const variants = p.variants as Record<string, string>
    expect(Object.keys(variants).sort()).toEqual(["1600", "320", "800"])
    expect(await exists(variants["320"])).toBe(true)
  })

  it("deneyimli üyenin fotoğrafı yayına girer ve sayaç artar; silince dosya ve sayaç gider", async () => {
    const r = await uploadUserPhoto({ campsiteId, userId: userIds[1], input: await jpeg() })
    expect(r.status).toBe("PUBLISHED")
    let c = await prisma.campsite.findUniqueOrThrow({ where: { id: campsiteId } })
    expect(c.photoCount).toBe(1)
    const p = await prisma.photo.findUniqueOrThrow({ where: { id: r.id } })
    const key = (p.variants as Record<string, string>)["800"]
    expect(await exists(key)).toBe(true)

    expect(await deletePhoto(r.id)).not.toBeNull()
    c = await prisma.campsite.findUniqueOrThrow({ where: { id: campsiteId } })
    expect(c.photoCount).toBe(0)
    expect(await prisma.photo.findUnique({ where: { id: r.id } })).toBeNull()
    expect(await exists(key)).toBe(false)
  })

  it("geçersiz dosyayı reddeder, kullanıcı başına sınırı uygular", async () => {
    await expect(uploadUserPhoto({ campsiteId, userId: userIds[0], input: Buffer.from("bu bir resim değil") })).rejects.toThrow()
    const img = await jpeg()
    for (let i = 0; i < MAX_PHOTOS_PER_USER_PER_CAMP - 1; i++) await uploadUserPhoto({ campsiteId, userId: userIds[0], input: img })
    await expect(uploadUserPhoto({ campsiteId, userId: userIds[0], input: img })).rejects.toBeInstanceOf(PhotoLimitError)
  }, 60_000)
})
