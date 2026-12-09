import { checkReadRateLimit, jsonWithEtag } from "@/lib/api-read"
import { countByMinRating, parseCampsiteFilters, searchCampsites } from "@/lib/services/campsites"

/**
 * Kamp listesi/arama. Parametreler (Türkçe, hatalı olan yok sayılır):
 * il, ilce, ucret, cadir, karavan, olanak, puan, q, bbox, yakin, yaricap, sirala, sayfa, boyut.
 * `puansayilari=1` yanıta `ratingCounts: {3,4,5}` ekler (puan hariç tüm filtreler uygulanarak). bbox verilirse total/ratingCounts o kutuya aittir.
 * `yakin` (kullanıcı konumu) varsa yanıt asla paylaşımlı önbelleğe girmez.
 */
export async function GET(request: Request) {
  const limited = await checkReadRateLimit()
  if (limited) return limited
  try {
    const url = new URL(request.url)
    const filters = parseCampsiteFilters(url.searchParams)
    const wantCounts = url.searchParams.get("puansayilari") === "1"
    const [base, ratingCounts] = await Promise.all([searchCampsites(filters), wantCounts ? countByMinRating(filters) : Promise.resolve(undefined)])
    const result = ratingCounts ? { ...base, ratingCounts } : base
    const cache = filters.near ? "private, no-store" : "public, s-maxage=60, stale-while-revalidate=300"
    return jsonWithEtag(request, result, cache)
  } catch (err) {
    console.error("[api/campsites]", err)
    return Response.json({ error: "internal", message: "Kamp alanları şu an alınamadı." }, { status: 500, headers: { "Cache-Control": "no-store" } })
  }
}
