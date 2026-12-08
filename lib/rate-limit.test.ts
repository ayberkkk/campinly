import { describe, expect, it } from "vitest"
import { ipFromHeaders, normalizeIp } from "./rate-limit"

const h = (o: Record<string, string>) => new Headers(o)

describe("ipFromHeaders", () => {
  it("none: başlıkları yok sayar", () => {
    expect(ipFromHeaders(h({ "x-forwarded-for": "1.2.3.4" }), "none")).toBe("unknown")
  })
  it("x-forwarded-for: sağdaki (vekilin eklediği) girişi alır", () => {
    expect(ipFromHeaders(h({ "x-forwarded-for": "6.6.6.6, 9.9.9.9" }), "x-forwarded-for")).toBe("9.9.9.9")
  })
  it("yalnızca seçilen başlığı okur", () => {
    expect(ipFromHeaders(h({ "x-real-ip": "5.5.5.5", "x-forwarded-for": "6.6.6.6" }), "x-real-ip")).toBe("5.5.5.5")
    expect(ipFromHeaders(h({ "x-real-ip": "5.5.5.5" }), "cf-connecting-ip")).toBe("unknown")
  })
  it("IPv6 /64'e indirgenir", () => {
    expect(normalizeIp("2001:db8:1:2:3:4:5:6")).toBe("2001:db8:1:2::/64")
  })
})
