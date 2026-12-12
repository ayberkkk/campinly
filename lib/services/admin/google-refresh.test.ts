import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
import { GoogleLimitError, GoogleUpstreamError } from "@/lib/services/google-places"
import { runRefresh } from "./google-refresh"

const rows = Array.from({ length: 6 }, (_, i) => ({ id: `c${i}`, googlePlaceId: `ChIJplace${i}abcdef` }))

describe("runRefresh", () => {
  it("sonuçları sınıflar; kuru çalıştırmada persist çağrılmaz", async () => {
    const persist = vi.fn()
    const refresh = vi.fn(async (id: string) => (id.includes("0") ? id : id.includes("1") ? "ChIJyeniKimlik12345" : null))
    const s = await runRefresh(rows.slice(0, 3), { refresh, persist, apply: false })
    expect(s).toMatchObject({ checked: 3, same: 1, changed: 1, removed: 1, errors: 0, stopped: null })
    expect(persist).not.toHaveBeenCalled()
  })
  it("401/403/429'da durur ve o satırı işaretlemez", async () => {
    for (const status of [401, 403, 429]) {
      const persist = vi.fn()
      const refresh = vi.fn().mockResolvedValueOnce("ChIJplace0abcdef").mockRejectedValue(new GoogleUpstreamError("x", status))
      const s = await runRefresh(rows, { refresh, persist, apply: true })
      expect(refresh).toHaveBeenCalledTimes(2)
      expect(persist).toHaveBeenCalledTimes(1)
      expect(s.stopped).toContain(String(status))
    }
  })
  it("limitte durur", async () => {
    const refresh = vi.fn().mockRejectedValue(new GoogleLimitError())
    expect((await runRefresh(rows, { refresh, persist: vi.fn(), apply: true })).stopped).toMatch(/limiti/)
    expect(refresh).toHaveBeenCalledTimes(1)
  })
  it("art arda 3 hatada durur; hatalı satırlar yine işaretlenir; başarı sayacı sıfırlar", async () => {
    const persist = vi.fn()
    const refresh = vi.fn().mockRejectedValue(new GoogleUpstreamError("boom", 500))
    const s = await runRefresh(rows, { refresh, persist, apply: true })
    expect(refresh).toHaveBeenCalledTimes(3)
    expect(persist).toHaveBeenCalledTimes(3)
    expect(persist).toHaveBeenCalledWith(rows[0], "error", null, undefined)
    expect(s.stopped).toMatch(/Art arda 3/)

    const r2 = vi.fn().mockRejectedValueOnce(new GoogleUpstreamError("a", 500)).mockRejectedValueOnce(new GoogleUpstreamError("b", 500)).mockResolvedValueOnce("ChIJplace2abcdef").mockRejectedValue(new GoogleUpstreamError("c", 500))
    const s2 = await runRefresh(rows.slice(0, 4), { refresh: r2, persist: vi.fn(), apply: true })
    expect(s2.stopped).toBeNull()
    expect(s2.errors).toBe(3)
  })
})
