/** Entegrasyon testi: dev DB gerekir. Yalnızca 2099 tarihli GooglePlacesUsage satırlarına dokunur. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const env = { GOOGLE_PLACES_ENABLED: true, GOOGLE_PLACES_API_KEY: "test-key", GOOGLE_PLACES_DAILY_LIMIT: 10, GOOGLE_PLACES_ADMIN_RESERVE: 2 as number | undefined }
vi.mock("@/lib/env", () => ({ getEnv: () => env }))

import { prisma } from "@/lib/db"
import { GoogleLimitError, reserveCall, type CallKind } from "./google-places"

const day = new Date("2099-03-05T12:00:00.000Z")
const dayKey = new Date("2099-03-05T00:00:00.000Z")
const read = () => prisma.googlePlacesUsage.findUniqueOrThrow({ where: { date: dayKey } })
const settle = (kind: CallKind, n: number) => Promise.allSettled(Array.from({ length: n }, () => reserveCall(kind, day)))
const okCount = (r: PromiseSettledResult<void>[]) => r.filter((x) => x.status === "fulfilled").length
const limitCount = (r: PromiseSettledResult<void>[]) => r.filter((x) => x.status === "rejected" && x.reason instanceof GoogleLimitError).length

beforeEach(async () => {
  env.GOOGLE_PLACES_DAILY_LIMIT = 10
  env.GOOGLE_PLACES_ADMIN_RESERVE = 2
  await prisma.googlePlacesUsage.deleteMany({ where: { date: dayKey } })
})
afterEach(async () => {
  await prisma.googlePlacesUsage.deleteMany({ where: { date: dayKey } })
})

describe("reserveCall (DB)", () => {
  it("eşzamanlı details: tam olarak limit-yedek kadar başarılı; yedek yönetime kalır; asla limit aşılmaz", async () => {
    const r = await settle("details", 40)
    expect(okCount(r)).toBe(8)
    expect(limitCount(r)).toBe(32)
    let u = await read()
    expect(u.detailsCalls).toBe(8)
    expect(u.blockedByLimit).toBe(32)

    const more = await Promise.allSettled([reserveCall("textSearch", day), reserveCall("adminDetails", day), reserveCall("textSearch", day), reserveCall("adminDetails", day)])
    expect(okCount(more)).toBe(2)
    expect(limitCount(more)).toBe(2)
    u = await read()
    expect(u.detailsCalls + u.textSearchCalls).toBe(10)
    expect(u.blockedByLimit).toBe(34)
    await expect(reserveCall("details", day)).rejects.toBeInstanceOf(GoogleLimitError)
    expect((await read()).detailsCalls + (await read()).textSearchCalls).toBe(10)
  })

  it("karışık eşzamanlı türler toplamda limiti aşmaz", async () => {
    const kinds: CallKind[] = ["details", "textSearch", "adminDetails"]
    const r = await Promise.allSettled(Array.from({ length: 60 }, (_, i) => reserveCall(kinds[i % 3]!, day)))
    const u = await read()
    expect(okCount(r)).toBe(10)
    expect(u.detailsCalls + u.textSearchCalls).toBe(10)
    expect(u.detailsCalls).toBeLessThanOrEqual(10)
    expect(u.blockedByLimit).toBe(50)
  })

  it("limit 0: hiçbir tür geçemez, sayaçlar artmaz, blockedByLimit artar", async () => {
    env.GOOGLE_PLACES_DAILY_LIMIT = 0
    env.GOOGLE_PLACES_ADMIN_RESERVE = undefined
    const r = [...(await settle("details", 5)), ...(await settle("textSearch", 3)), ...(await settle("adminDetails", 2))]
    expect(okCount(r)).toBe(0)
    expect(limitCount(r)).toBe(10)
    const u = await read()
    expect(u).toMatchObject({ detailsCalls: 0, textSearchCalls: 0, blockedByLimit: 10 })
  })
})
