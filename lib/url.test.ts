import { describe, expect, it } from "vitest"
import { safeHttpUrl } from "./url"

describe("safeHttpUrl", () => {
  it("http/https kabul", () => {
    expect(safeHttpUrl("https://example.com/kamp?a=1")).toBe("https://example.com/kamp?a=1")
    expect(safeHttpUrl("http://example.org")).toBe("http://example.org/")
    expect(safeHttpUrl("  https://example.com  ")).toBe("https://example.com/")
  })
  it("diğer şemalar ve userinfo reddedilir", () => {
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "ftp://x.com", "file:///etc/passwd", "//evil.com", "https://user:pw@example.com", "https://user@example.com", "https://localhost", "https://exa mple.com", "", "yok"]) {
      expect(safeHttpUrl(bad)).toBeNull()
    }
    expect(safeHttpUrl(null)).toBeNull()
    expect(safeHttpUrl(undefined)).toBeNull()
  })
})
