import { connection } from "next/server"
import { cachedSitemapEntries } from "@/lib/seo/sitemap-cache"
import { renderSitemapIndex, xmlResponse } from "@/lib/seo/sitemap-xml"
import { absoluteUrl } from "@/lib/seo/jsonld"

/** Site haritası dizini: türlere bölünmüş dosyaları listeler (lib/seo/sitemap-xml.ts). robots.ts bu adresi bildirir. */
export async function GET() {
  // Derlemede üretilmesin: imajda veritabanı yok; yeniden başlatmadan sonraki ilk istek boş haritayı alıyordu.
  await connection()
  return xmlResponse(renderSitemapIndex(await cachedSitemapEntries(), absoluteUrl))
}
