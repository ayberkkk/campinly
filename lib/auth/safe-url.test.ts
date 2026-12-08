import { describe, expect, it } from "vitest"
import { safeCallbackUrl } from "./safe-url"

describe("safeCallbackUrl", () => {
  it("site içi yolları kabul eder", () => {
    expect(safeCallbackUrl("/hesap")).toBe("/hesap")
    expect(safeCallbackUrl("/kamp/abc?x=1#y")).toBe("/kamp/abc?x=1#y")
  })
  it("dış/şüpheli adresleri reddeder", () => {
    for (const bad of ["https://x.com", "//x.com", "/\\x.com", "javascript:1", "", "hesap", "/a\nb", undefined, 5]) {
      expect(safeCallbackUrl(bad)).toBe("/")
    }
  })
})
