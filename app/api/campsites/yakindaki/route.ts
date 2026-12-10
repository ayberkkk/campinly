import { checkReadRateLimit, jsonWithEtag } from "@/lib/api-read"
import { nearbyForSuggest } from "@/lib/services/suggest"
import { nearbyQuerySchema } from "@/lib/validation/suggest"

/**
 * Öneri formu için 300 m içindeki YAYINDAKİ kamplar (en çok 5, mesafeye göre). Parametreler: `lat`, `lng` (Türkiye sınırları içinde).
 * Yanıt: { items: [{ slug, name, displayName, distanceM }] } (displayName: sitenin görünen ad kuralı). Kullanıcı konumu olduğundan önbelleksizdir. Hatalı parametre: 400.
 */
export async function GET(request: Request) {
  const limited = await checkReadRateLimit()
  if (limited) return limited
  const sp = new URL(request.url).searchParams
  const q = nearbyQuerySchema.safeParse({ lat: sp.get("lat") ?? "", lng: sp.get("lng") ?? "" })
  if (!q.success) return Response.json({ error: "bad_request", message: q.error.issues[0]?.message ?? "Geçersiz konum." }, { status: 400, headers: { "Cache-Control": "no-store" } })
  try {
    const rows = await nearbyForSuggest(q.data.lat, q.data.lng)
    return jsonWithEtag(request, { items: rows.map((r) => ({ slug: r.slug, name: r.name, displayName: r.displayName, distanceM: r.distanceM })) }, "private, no-store")
  } catch (err) {
    console.error("[api/campsites/yakindaki]", err)
    return Response.json({ error: "internal", message: "Yakındaki kamplar şu an alınamadı." }, { status: 500, headers: { "Cache-Control": "no-store" } })
  }
}
