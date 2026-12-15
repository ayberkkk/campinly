import { describe, expect, it } from "vitest"
import { isSitemapGroup, renderSitemapIndex, renderUrlset, sitemapGroup } from "./sitemap-xml"

const B = "https://campinly.com"
const abs = (p: string) => `${B}${p}`

describe("sitemapGroup", () => {
  it("yolu türe eşler", () => {
    expect(sitemapGroup(`${B}/kamp/olympos-mocamp`)).toBe("kamplar")
    expect(sitemapGroup(`${B}/kamp-alanlari`)).toBe("yerler")
    expect(sitemapGroup(`${B}/kamp-alanlari/edirne/enez`)).toBe("yerler")
    expect(sitemapGroup(`${B}/blog/konu/rehber`)).toBe("blog")
    expect(sitemapGroup(`${B}/forum/genel/bir-konu`)).toBe("forum")
    expect(sitemapGroup(`${B}/`)).toBe("sayfalar")
    expect(sitemapGroup(`${B}/yasal/acik-riza`)).toBe("sayfalar")
  })

  it("bilinmeyen dosya adını reddeder", () => {
    expect(isSitemapGroup("kamplar")).toBe(true)
    expect(isSitemapGroup("../etc")).toBe(false)
    expect(isSitemapGroup(undefined)).toBe(false)
  })
})

describe("renderUrlset", () => {
  it("loc kaçışlanır, lastmod yalnızca tarih varsa yazılır", () => {
    const xml = renderUrlset([
      { url: `${B}/kamp/a?x=1&y=2` },
      { url: `${B}/kamp/b`, lastModified: new Date("2026-12-01T10:00:00Z") },
      { url: `${B}/kamp/c`, lastModified: "2026-12-02T00:00:00.000Z" as unknown as Date },
    ])
    expect(xml).toContain("<loc>https://campinly.com/kamp/a?x=1&amp;y=2</loc></url>")
    expect(xml).toContain("<loc>https://campinly.com/kamp/b</loc><lastmod>2026-12-01T10:00:00.000Z</lastmod>")
    expect(xml).toContain("<lastmod>2026-12-02T00:00:00.000Z</lastmod>")
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset')).toBe(true)
  })
})

describe("renderSitemapIndex", () => {
  it("yalnızca dolu türleri sırayla listeler; lastmod = en yeni tarih", () => {
    const xml = renderSitemapIndex(
      [
        { url: `${B}/` },
        { url: `${B}/kamp-alanlari/izmir` },
        { url: `${B}/kamp/a`, lastModified: new Date("2026-12-01T00:00:00Z") },
        { url: `${B}/kamp/b`, lastModified: new Date("2026-12-05T00:00:00Z") },
      ],
      abs,
    )
    expect(xml).toContain("<sitemap><loc>https://campinly.com/sitemaps/sayfalar.xml</loc></sitemap>")
    expect(xml).toContain("<sitemap><loc>https://campinly.com/sitemaps/yerler.xml</loc></sitemap>")
    expect(xml).toContain("<sitemap><loc>https://campinly.com/sitemaps/kamplar.xml</loc><lastmod>2026-12-05T00:00:00.000Z</lastmod></sitemap>")
    expect(xml).not.toContain("blog.xml")
    expect(xml).not.toContain("forum.xml")
    expect(xml.indexOf("sayfalar.xml")).toBeLessThan(xml.indexOf("kamplar.xml"))
  })
})
