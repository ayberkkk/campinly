import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

// proxy.ts config.matcher Next tarafından statik okunur; bu yüzden dosyadan çıkarıp derliyoruz.
// Gerileme koruması: `\.` yerine `\\.` yazılmazsa matcher yalnızca "/" ile eşleşir ve /hesap, /admin korumasız kalır.
function compiledMatcher(): RegExp {
  const src = readFileSync(join(__dirname, "..", "proxy.ts"), "utf8")
  const m = src.match(/matcher:\s*\[\s*("(?:[^"\\]|\\.)*")\s*\]/)
  if (!m) throw new Error("proxy.ts içinde matcher bulunamadı")
  const pattern = JSON.parse(m[1]) as string
  return new RegExp(`^${pattern}$`)
}

describe("proxy matcher", () => {
  const re = compiledMatcher()

  it.each(["/", "/hesap", "/hesap/onay", "/admin", "/admin/kullanicilar", "/giris", "/kayit", "/kamp/kabak-koyu", "/forum", "/forum/genel", "/forum/genel/bir-konu", "/forum/yeni", "/forum/ara"])(
    "%s proxy'den geçer",
    (path) => expect(re.test(path)).toBe(true),
  )

  it.each(["/api/auth/session", "/yasal/aydinlatma-metni", "/_next/static/chunk.js", "/_next/image", "/favicon.ico", "/manifest.webmanifest"])(
    "%s proxy dışında kalır",
    (path) => expect(re.test(path)).toBe(false),
  )
})
