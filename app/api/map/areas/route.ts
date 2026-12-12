import { checkReadRateLimit, jsonWithEtag } from "@/lib/api-read"
import { parseCampsiteFilters } from "@/lib/services/campsite-filters"
import { getDistrictArea, getProvinceArea, getRegionAreas } from "@/lib/services/map-areas"

/** Harita sınırları (GeoJSON): parametresiz 7 bölge; `il` ile tek il; `il` + `ilce` ile tek ilçe. */
export async function GET(request: Request) {
  const limited = await checkReadRateLimit()
  if (limited) return limited
  try {
    const { il, ilce } = parseCampsiteFilters(new URL(request.url).searchParams)
    const fc = il ? await (ilce ? getDistrictArea(il, ilce) : getProvinceArea(il)) : await getRegionAreas()
    // Boş sonuç (bilinmeyen il, sınırlar henüz yüklenmemiş) saklanmasın
    const cache = fc.features.length ? "public, max-age=86400, stale-while-revalidate=604800" : "no-store"
    return jsonWithEtag(request, fc, cache)
  } catch (err) {
    console.error("[api/map/areas]", err)
    return Response.json({ error: "internal", message: "Harita sınırları şu an alınamadı." }, { status: 500, headers: { "Cache-Control": "no-store" } })
  }
}
