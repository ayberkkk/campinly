import { describe, expect, it } from "vitest"
import { isRecentAuth, RECENT_AUTH_MS } from "./recent-auth"

describe("isRecentAuth", () => {
  const now = 1_800_000_000_000
  it("10 dakika içindeki girişi kabul eder", () => {
    expect(isRecentAuth(now - 1000, now)).toBe(true)
    expect(isRecentAuth(now - RECENT_AUTH_MS, now)).toBe(true)
  })
  it("eski, eksik, sıfır ve gelecekteki (saat sapması aşan) damgayı reddeder", () => {
    expect(isRecentAuth(now - RECENT_AUTH_MS - 1, now)).toBe(false)
    expect(isRecentAuth(undefined, now)).toBe(false)
    expect(isRecentAuth(0, now)).toBe(false)
    expect(isRecentAuth(Number.NaN, now)).toBe(false)
    expect(isRecentAuth(now + 5 * 60_000, now)).toBe(false)
  })
})
