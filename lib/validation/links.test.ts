import { describe, expect, it } from "vitest"
import { containsLinkStrict } from "./links"

describe("containsLinkStrict", () => {
  it.each([
    "bkz https://evil.shop",
    "[x](https&#58;//evil.shop)",
    "[x](h&#116;tps://evil.shop)",
    "[x](https&colon;//evil.shop)",
    "[x](mailto:a@b.co)",
    "[x][r]\n\n[r]: /gizli",
    "<https://evil.shop>",
    "evil&#46;com sitesine bakın",
    "www.evil.shop",
    "kişi@example.org yazın",
  ])("bağlantı say: %s", (t) => expect(containsLinkStrict(t)).toBe(true))

  it.each(["Sakin, temiz ve gölgeli bir alan.", "**Kalın** ve _italik_ metin\n\n- madde 1\n- madde 2", "Fiyat 100 TL; 2 gece kaldık &amp; memnun kaldık."])(
    "bağlantı sayma: %s",
    (t) => expect(containsLinkStrict(t)).toBe(false),
  )
})
