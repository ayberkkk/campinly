import { checkReadRateLimit, preparedJson } from "@/lib/api-read"
import { getMapPointsSerialized, parseCampsiteFilters } from "@/lib/services/campsites"

/**
 * Hafif GeoJSON noktaları (en çok 5000). /api/campsites ile AYNI filtre parametreleri (il, ilce, ucret, cadir, karavan,
 * olanak, puan, q, bbox, yakin, yaricap); sayfalama/sıralama yok sayılır. `yakin` (kullanıcı konumu) varsa özel/önbelleksiz.
 */
export async function GET(request: Request) {
  const limited = await checkReadRateLimit()
  if (limited) return limited
  try {
    const filters = parseCampsiteFilters(new URL(request.url).searchParams)
    const { text, etag } = await getMapPointsSerialized(filters)
    const cache = filters.near ? "private, no-store" : "public, s-maxage=60, stale-while-revalidate=300"
    return preparedJson(request, text, etag, cache)
  } catch (err) {
    console.error("[api/map/points]", err)
    return Response.json({ error: "internal", message: "Harita noktaları şu an alınamadı." }, { status: 500, headers: { "Cache-Control": "no-store" } })
  }
}
