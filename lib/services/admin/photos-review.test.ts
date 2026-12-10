/** Entegrasyon testi: dev DB + MinIO gerekir. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { ForbiddenError } from "@/lib/authz"
import { prisma } from "@/lib/db"
import { listNotifications } from "@/lib/services/notifications"
import { putObject } from "@/lib/storage/s3"
import { publicUrl } from "@/lib/storage/url"
import { approvePhotos, listPendingPhotos, rejectPhotos } from "./photos-review"
import { actor, cleanup, mkCamp, mkUser, run } from "./test-helpers"

const userIds: string[] = []
const campIds: string[] = []
let mod: Awaited<ReturnType<typeof mkUser>>
let member: Awaited<ReturnType<typeof mkUser>>
let uploader: Awaited<ReturnType<typeof mkUser>>
let camp: Awaited<ReturnType<typeof mkCamp>>
const exists = async (key: string) => (await fetch(publicUrl(key), { method: "HEAD" })).ok
let n = 0

async function pending(status: "PENDING" | "PUBLISHED" = "PENDING", createdAt?: Date) {
  const base = `test/adm-${run}/p${n++}`
  const keys = [`${base}-320.webp`, `${base}-1600.webp`]
  for (const k of keys) await putObject(k, Buffer.from("x"), "image/webp")
  return prisma.photo.create({
    data: { uploaderId: uploader.id, source: "USER", campsiteId: camp.id, storageKey: keys[1], width: 1600, height: 900, variants: { "320": keys[0], "1600": keys[1] }, status, caption: "Gün doğumu", createdAt },
  })
}

beforeAll(async () => {
  mod = await mkUser(userIds, "mod", { role: "MODERATOR" })
  member = await mkUser(userIds, "mem")
  uploader = await mkUser(userIds, "up")
  camp = await mkCamp(campIds, "pr")
})

afterAll(async () => {
  await cleanup({ userIds, campIds })
  await prisma.$disconnect()
})

describe("fotoğraf onay kuyruğu", () => {
  it("en eski önce listeler; kamp, il ve yükleyen bilgisi var; e-posta yok; üye göremez", async () => {
    const newer = await pending("PENDING", new Date("2030-01-02"))
    const older = await pending("PENDING", new Date("2030-01-01"))
    const page = await listPendingPhotos(actor(mod), 1)
    const ids = page.items.map((i) => i.id)
    expect(ids.indexOf(older.id)).toBeLessThan(ids.indexOf(newer.id))
    const item = page.items.find((i) => i.id === older.id)!
    expect(item).toMatchObject({ caption: "Gün doğumu", width: 1600, height: 900, campsite: { slug: camp.slug, name: camp.name }, uploader: { id: uploader.id, username: uploader.username } })
    expect(item.thumbUrl).toContain("-320.webp")
    expect(item.largeUrl).toContain("-1600.webp")
    expect(JSON.stringify(page)).not.toContain("@test.local")
    await expect(listPendingPhotos(actor(member))).rejects.toBeInstanceOf(ForbiddenError)
    await rejectPhotos(actor(mod), [newer.id, older.id], "LOW_QUALITY")
  })

  it("onay: PUBLISHED, photoCount, approvedPostCount +1, PHOTOGRAPHER rozeti, etiketler; kapak atanmaz; ikinci onay atlanır", async () => {
    await prisma.photo.deleteMany({ where: { campsiteId: camp.id } })
    await prisma.campsite.update({ where: { id: camp.id }, data: { photoCount: 0, coverPhotoId: null } })
    for (let i = 0; i < 4; i++) await pending("PUBLISHED")
    await prisma.campsite.update({ where: { id: camp.id }, data: { photoCount: 4 } })
    const target = await pending("PENDING")
    const res = await approvePhotos(actor(mod), [target.id, target.id], { ip: "9.9.9.9" })
    expect(res.done).toEqual([target.id])
    expect(res.tags).toEqual(expect.arrayContaining([`campsite:${camp.slug}`, `user:${uploader.id}`]))
    expect(await prisma.photo.findUniqueOrThrow({ where: { id: target.id } })).toMatchObject({ status: "PUBLISHED" })
    expect(await prisma.campsite.findUniqueOrThrow({ where: { id: camp.id } })).toMatchObject({ photoCount: 5, coverPhotoId: null })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: uploader.id } })).approvedPostCount).toBe(1)
    expect(await prisma.userBadge.count({ where: { userId: uploader.id, badge: { code: "PHOTOGRAPHER" } } })).toBe(1)
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { targetId: target.id, action: "photo.approve" } })
    expect(audit).toMatchObject({ actorId: mod.id, ip: "9.9.9.9" })
    expect(audit.metadata).toMatchObject({ targetUserId: uploader.id })

    const again = await approvePhotos(actor(mod), [target.id, "yokyokyokyokyokyok"])
    expect(again.done).toEqual([])
    expect(again.skipped).toEqual([{ id: target.id, reason: "not_pending" }, { id: "yokyokyokyokyokyok", reason: "not_found" }])
    expect((await prisma.user.findUniqueOrThrow({ where: { id: uploader.id } })).approvedPostCount).toBe(1)
    await expect(approvePhotos(actor(member), [target.id])).rejects.toBeInstanceOf(ForbiddenError)
  })

  it("red: DELETED, depo nesneleri silinir, yükleyene PHOTO_REJECTED bildirimi (liste Türkçe gerekçeyi gösterir), AuditLog", async () => {
    const p = await pending("PENDING")
    const keys = Object.values(p.variants as Record<string, string>)
    expect(await exists(keys[0])).toBe(true)
    const res = await rejectPhotos(actor(mod), [p.id], "PRIVACY", { ip: "unknown" })
    expect(res.done).toEqual([p.id])
    expect((await prisma.photo.findUniqueOrThrow({ where: { id: p.id } })).status).toBe("DELETED")
    expect(await exists(keys[0])).toBe(false)
    expect(await exists(keys[1])).toBe(false)
    const note = await prisma.notification.findFirstOrThrow({ where: { userId: uploader.id, type: "PHOTO_REJECTED" }, orderBy: { createdAt: "desc" } })
    expect(note.payload).toEqual({ campsiteSlug: camp.slug, campsiteName: camp.name, reason: "PRIVACY" })
    const list = await listNotifications(uploader.id, 1)
    const item = list.items.find((i) => i.id === note.id)!
    expect(item).toMatchObject({ type: "PHOTO_REJECTED", message: "Kişi yüzü / gizlilik", subject: camp.name, href: `/kamp/${camp.slug}`, actor: null, removed: false })
    expect(list.unread).toBeGreaterThan(0)
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { targetId: p.id, action: "photo.reject" } })
    expect(audit.metadata).toMatchObject({ photoReason: "PRIVACY", targetUserId: uploader.id })
    expect(audit.ip).toBeNull()
    // Yayındaki sayaç etkilenmez (PENDING sayılmıyordu)
    expect((await prisma.campsite.findUniqueOrThrow({ where: { id: camp.id } })).photoCount).toBe(5)
  })
})
