/** Entegrasyon testi: dev DB gerekir. Yalnızca Google fetch'i taklit edilir; bugünkü GooglePlacesUsage satırı geri yüklenir. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const env = { GOOGLE_PLACES_ENABLED: true, GOOGLE_PLACES_API_KEY: "test-key", GOOGLE_PLACES_DAILY_LIMIT: 100000, GOOGLE_PLACES_ADMIN_RESERVE: undefined as number | undefined }
vi.mock("@/lib/env", () => ({ getEnv: () => env }))

import { prisma } from "@/lib/db"
import { __setFetcher, refreshPlaceId } from "@/lib/services/google-places"
import { runRefresh, type RefreshRow } from "./google-refresh"
import { persistRefresh } from "./google-refresh-persist"
import { cleanup, mkCamp, run } from "./test-helpers"

const campIds: string[] = []
const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`)
let savedUsage: { date: Date; detailsCalls: number; textSearchCalls: number; blockedByLimit: number } | null = null
const P = (k: string) => `ChIJrf${run}${k}`.padEnd(14, "x")

// P("ok") aynı, P("mv") yeni kimlik, P("gone") 404, P("err") 500
const fetchMock = vi.fn(async (url: string | URL | Request) => {
  const u = String(url)
  const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status })
  if (u.includes(P("ok"))) return j({ id: P("ok") })
  if (u.includes(P("mv"))) return j({ id: P("new") })
  if (u.includes(P("gone"))) return j({}, 404)
  return j({}, 500)
})

beforeAll(async () => {
  savedUsage = await prisma.googlePlacesUsage.findUnique({ where: { date: today } })
})
beforeEach(async () => {
  __setFetcher(fetchMock as unknown as typeof fetch)
  // googlePlaceId artık benzersiz: önceki testlerin kimlikleri sonrakilerle çakışmasın
  await prisma.campsite.updateMany({ where: { id: { in: campIds } }, data: { googlePlaceId: null } })
})
afterAll(async () => {
  __setFetcher(null)
  await prisma.googlePlacesUsage.deleteMany({ where: { date: today } })
  if (savedUsage) await prisma.googlePlacesUsage.create({ data: savedUsage })
  await prisma.auditLog.deleteMany({ where: { targetId: { in: campIds } } })
  await cleanup({ userIds: [], campIds })
  await prisma.$disconnect()
})

let seq = 0
async function setup() {
  const n = ++seq
  const old = new Date("2020-01-01T00:00:00.000Z")
  const mk = async (key: string, pid: string) => {
    const c = await mkCamp(campIds, `rf${n}${key}`)
    await prisma.campsite.update({ where: { id: c.id }, data: { googlePlaceId: pid, googlePlaceIdCheckedAt: old } })
    return { id: c.id, googlePlaceId: pid } satisfies RefreshRow
  }
  const rows = [await mk("1", P("ok")), await mk("2", P("mv")), await mk("3", P("gone")), await mk("4", P("err"))]
  return { rows, old }
}
const get = (id: string) => prisma.campsite.findUniqueOrThrow({ where: { id }, select: { googlePlaceId: true, googlePlaceIdCheckedAt: true } })

describe("runRefresh + persistRefresh (DB)", () => {
  it("kuru çalıştırma: hiçbir şey yazılmaz", async () => {
    const { rows, old } = await setup()
    const s = await runRefresh(rows, { refresh: refreshPlaceId, persist: persistRefresh, apply: false })
    expect(s).toMatchObject({ checked: 4, same: 1, changed: 1, removed: 1, errors: 1 })
    for (const r of rows) {
      const c = await get(r.id)
      expect(c.googlePlaceId).toBe(r.googlePlaceId)
      expect(c.googlePlaceIdCheckedAt?.getTime()).toBe(old.getTime())
    }
    expect(await prisma.auditLog.count({ where: { targetId: { in: rows.map((r) => r.id) } } })).toBe(0)
  })

  it("--apply: 404'te kaldırır + audit (actorId null, refresh-script); değişimde yenisini yazar; hata/aynı satırlar işaretlenir", async () => {
    const { rows, old } = await setup()
    const [ok, mv, gone, err] = rows as [RefreshRow, RefreshRow, RefreshRow, RefreshRow]
    const s = await runRefresh(rows, { refresh: refreshPlaceId, persist: persistRefresh, apply: true })
    expect(s).toMatchObject({ checked: 4, same: 1, changed: 1, removed: 1, errors: 1, stopped: null })

    const g = await get(gone.id)
    expect(g).toEqual({ googlePlaceId: null, googlePlaceIdCheckedAt: null })
    const ga = await prisma.auditLog.findMany({ where: { targetId: gone.id } })
    expect(ga).toHaveLength(1)
    expect(ga[0]).toMatchObject({ actorId: null, action: "campsite.google_unmatch", targetType: "CAMPSITE", metadata: { placeId: gone.googlePlaceId, source: "refresh-script" } })

    const m = await get(mv.id)
    expect(m.googlePlaceId).toBe(P("new"))
    expect(m.googlePlaceIdCheckedAt!.getTime()).toBeGreaterThan(old.getTime())
    const ma = await prisma.auditLog.findMany({ where: { targetId: mv.id } })
    expect(ma[0]).toMatchObject({ actorId: null, action: "campsite.google_match", metadata: { placeId: P("new"), previousPlaceId: mv.googlePlaceId, source: "refresh-script" } })

    for (const r of [ok, err]) {
      const c = await get(r.id)
      expect(c.googlePlaceId).toBe(r.googlePlaceId)
      expect(c.googlePlaceIdCheckedAt!.getTime()).toBeGreaterThan(old.getTime())
      expect(await prisma.auditLog.count({ where: { targetId: r.id } })).toBe(0)
    }
  })

  it("satır arada başka kimliğe değiştiyse persist dokunmaz", async () => {
    const { rows } = await setup()
    const r = rows[2]!
    await prisma.campsite.update({ where: { id: r.id }, data: { googlePlaceId: P("manual") } })
    await persistRefresh(r, "removed", null)
    expect((await get(r.id)).googlePlaceId).toBe(P("manual"))
    expect(await prisma.auditLog.count({ where: { targetId: r.id } })).toBe(0)
  })

  it("yeni kimlik başka kampa bağlıysa (P2002) persist atlar ve raporlar", async () => {
    const { rows } = await setup()
    const r = rows[1]!
    const other = await mkCamp(campIds, `rfdup${++seq}`)
    await prisma.campsite.update({ where: { id: other.id }, data: { googlePlaceId: P("dup") } })
    const log = vi.fn()
    await expect(persistRefresh(r, "changed", P("dup"), log)).resolves.toBeUndefined()
    expect((await get(r.id)).googlePlaceId).toBe(r.googlePlaceId)
    expect(log).toHaveBeenCalledOnce()
    expect(await prisma.auditLog.count({ where: { targetId: r.id } })).toBe(0)
  })
})
