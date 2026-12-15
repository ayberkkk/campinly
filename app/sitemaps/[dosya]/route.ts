import { connection } from "next/server"
import { cachedSitemapEntries } from "@/lib/seo/sitemap-cache"
import { isSitemapGroup, renderUrlset, sitemapGroup, xmlResponse } from "@/lib/seo/sitemap-xml"

/** Tek türün site haritası: /sitemaps/kamplar.xml, /sitemaps/yerler.xml ... */
export async function GET(_req: Request, { params }: { params: Promise<{ dosya: string }> }) {
  const group = /^([a-z]+)\.xml$/.exec((await params).dosya)?.[1]
  if (!isSitemapGroup(group)) return new Response("Not found", { status: 404 })
  await connection()
  const entries = (await cachedSitemapEntries()).filter((e) => sitemapGroup(e.url) === group)
  return xmlResponse(renderUrlset(entries))
}
