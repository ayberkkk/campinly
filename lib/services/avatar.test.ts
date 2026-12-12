/** Entegrasyon testi: dev DB + MinIO gerekir. */
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { publicUrl } from "@/lib/storage/url"
import { avatarUrl } from "@/lib/ui/avatar"
import { AVATAR_MAX_BYTES } from "@/lib/validation/account"
import { AvatarError, processAvatar, removeAvatar, setAvatar } from "./avatar"

const tag = `avtest-${Date.now()}`
let userId = ""
const exists = async (key: string) => (await fetch(publicUrl(key), { method: "HEAD" })).ok

beforeAll(async () => {
  userId = (await prisma.user.create({ data: { email: `${tag}@test.local`, username: `av${Date.now().toString(36)}`, displayName: "Avatar Testi", emailVerified: new Date(), image: "https://lh3.googleusercontent.com/a/x" } })).id
})
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: userId } })
  await prisma.$disconnect()
})

const png = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: { r: 200, g: 60, b: 40 } } }).png().toBuffer()

describe("processAvatar", () => {
  it("256x256 kare WebP üretir (dikdörtgen girdi kırpılır)", async () => {
    const out = await processAvatar(await png(900, 300))
    const m = await sharp(out).metadata()
    expect(m).toMatchObject({ format: "webp", width: 256, height: 256 })
  })
  it("EXIF/GPS silinir ve yön piksellere uygulanır", async () => {
    const withExif = await sharp({ create: { width: 400, height: 200, channels: 3, background: "#3a7" } })
      .jpeg()
      .withExif({ IFD0: { Copyright: "gizli-telif", Make: "kamera" } })
      .withMetadata({ orientation: 6 })
      .toBuffer()
    expect((await sharp(withExif).metadata()).exif).toBeTruthy()
    const out = await sharp(await processAvatar(withExif)).metadata()
    expect(out.exif).toBeUndefined()
    expect(out.icc).toBeUndefined()
    expect(out.orientation).toBeUndefined()
  })
  it("izin verilmeyen biçim, bozuk ve boş dosya, 5 MB üstü reddedilir", async () => {
    await expect(processAvatar(await sharp({ create: { width: 10, height: 10, channels: 3, background: "#000" } }).gif().toBuffer())).rejects.toThrow(AvatarError)
    await expect(processAvatar(Buffer.from("bu bir görsel değil"))).rejects.toThrow(AvatarError)
    await expect(processAvatar(Buffer.alloc(0))).rejects.toThrow(AvatarError)
    await expect(processAvatar(Buffer.alloc(AVATAR_MAX_BYTES + 1))).rejects.toThrow(/büyük/)
  })
  it("SVG (metin tabanlı) reddedilir", async () => {
    await expect(processAvatar(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>'))).rejects.toThrow(AvatarError)
  })
})

describe("setAvatar / removeAvatar", () => {
  it("anahtar avatars/<userId>/<rastgele>.webp; yenisi eskisini depodan siler; satır güncellenir", async () => {
    const a = await setAvatar(userId, await png(500, 500))
    expect(a.avatarKey).toMatch(new RegExp(`^avatars/${userId}/[0-9a-f]{24}\.webp$`))
    expect(a.url).toBe(publicUrl(a.avatarKey))
    expect(await exists(a.avatarKey)).toBe(true)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).avatarKey).toBe(a.avatarKey)

    const b = await setAvatar(userId, await png(300, 400))
    expect(b.avatarKey).not.toBe(a.avatarKey)
    expect(await exists(b.avatarKey)).toBe(true)
    expect(await exists(a.avatarKey)).toBe(false)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).avatarKey).toBe(b.avatarKey)
  })
  it("görüntüleme önceliği: avatarKey -> Google görseli -> null", async () => {
    const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } })
    expect(avatarUrl(u)).toBe(publicUrl(u.avatarKey!))
    expect(avatarUrl({ avatarKey: null, image: "https://lh3.googleusercontent.com/a/x" })).toBe("https://lh3.googleusercontent.com/a/x")
    expect(avatarUrl({ avatarKey: null, image: null })).toBeNull()
    expect(avatarUrl(null)).toBeNull()
  })
  it("kaldırma: avatarKey null, dosya depodan silinir; ikinci kez değişiklik yok", async () => {
    const key = (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).avatarKey!
    expect(await removeAvatar(userId)).toBe(true)
    expect(await exists(key)).toBe(false)
    expect(await prisma.user.findUniqueOrThrow({ where: { id: userId } })).toMatchObject({ avatarKey: null, image: null })
    expect(await removeAvatar(userId)).toBe(false)
  })
  it("silinmiş üyeye avatar yazılmaz ve yüklenen dosya temizlenir", async () => {
    const d = await prisma.user.create({ data: { email: `${tag}-d@test.local`, username: `avd${Date.now().toString(36)}`, displayName: "Silinmiş üye", status: "DELETED", deletedAt: new Date() } })
    try {
      await expect(setAvatar(d.id, await png(64, 64))).rejects.toThrow(AvatarError)
      expect((await prisma.user.findUniqueOrThrow({ where: { id: d.id } })).avatarKey).toBeNull()
    } finally {
      await prisma.user.delete({ where: { id: d.id } })
    }
  })
})
