import { beforeEach, describe, expect, it, vi } from "vitest"

const findFirst = vi.fn()
const enforce = vi.fn()
const configured = vi.fn()
const fetchDetails = vi.fn()
vi.mock("@/lib/db", () => ({ prisma: { campsite: { findFirst: (...a: unknown[]) => findFirst(...a) } } }))
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: (...a: unknown[]) => enforce(...a), getClientIp: async () => "1.2.3.4" }))
vi.mock("@/lib/services/google-places", () => {
  class GoogleDisabledError extends Error {}
  class GoogleLimitError extends Error {}
  return { GoogleDisabledError, GoogleLimitError, isGoogleConfigured: () => configured(), fetchPlaceDetails: (...a: unknown[]) => fetchDetails(...a) }
})

import { GoogleLimitError } from "@/lib/services/google-places"
import { GET } from "./[campsiteId]/route"

const call = () => GET(new Request("http://x/api/google-places/c1"), { params: Promise.resolve({ campsiteId: "c1" }) })

beforeEach(() => {
  findFirst.mockReset().mockResolvedValue({ googlePlaceId: "ChIJabcdefghij" })
  enforce.mockReset().mockResolvedValue({ ok: true })
  configured.mockReset().mockReturnValue(true)
  fetchDetails.mockReset().mockResolvedValue({ rating: 4, ratingCount: 1, mapsUrl: null, reviews: [] })
  vi.spyOn(console, "error").mockImplementation(() => {})
})

describe("GET /api/google-places/[campsiteId]", () => {
  it("bayrak kapalı → 404 (DB ve hız sınırına dokunmaz)", async () => {
    configured.mockReturnValue(false)
    expect((await call()).status).toBe(404)
    expect(findFirst).not.toHaveBeenCalled()
    expect(enforce).not.toHaveBeenCalled()
  })
  it("hız sınırı → 429 ve DB araması yapılmaz", async () => {
    enforce.mockResolvedValue({ ok: false, message: "çok", retryAfterSec: 30 })
    const res = await call()
    expect(res.status).toBe(429)
    expect(res.headers.get("Retry-After")).toBe("30")
    expect(findFirst).not.toHaveBeenCalled()
  })
  it("yayında olmayan kamp → 404", async () => {
    findFirst.mockResolvedValue(null)
    expect((await call()).status).toBe(404)
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "c1", status: "PUBLISHED" } }))
  })
  it("placeId yok → 204", async () => {
    findFirst.mockResolvedValue({ googlePlaceId: null })
    expect((await call()).status).toBe(204)
    expect(fetchDetails).not.toHaveBeenCalled()
  })
  it("başarı → 200, no-store", async () => {
    const res = await call()
    expect(res.status).toBe(200)
    expect(res.headers.get("Cache-Control")).toBe("no-store")
  })
  it("limit → 503, yukarı akış hatası → 502", async () => {
    fetchDetails.mockRejectedValueOnce(new GoogleLimitError())
    expect((await call()).status).toBe(503)
    fetchDetails.mockRejectedValueOnce(new Error("boom"))
    expect((await call()).status).toBe(502)
  })
})
