import { prisma } from "@/lib/db"
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit"
import { fetchPlaceDetails, GoogleDisabledError, GoogleLimitError, isGoogleConfigured } from "@/lib/services/google-places"

const noStore = { "Cache-Control": "no-store" }
const fail = (status: number, error: string, message: string, extra: HeadersInit = {}) =>
  Response.json({ error, message }, { status, headers: { ...noStore, ...extra } })

/**
 * Google puanı + yorumları (aşama g). Yalnızca tıklamada istemciden çağrılır; yanıt DB'ye yazılmaz, tarayıcı/CDN önbelleği yok.
 * Sıra: bayrak kapalı → 404; IP hız sınırı → 429 (DB aramasından önce); yayında olmayan kamp → 404; `googlePlaceId` yok → 204; günlük limit → 503 (limit).
 */
export async function GET(_req: Request, ctx: { params: Promise<{ campsiteId: string }> }) {
  if (!isGoogleConfigured()) return new Response(null, { status: 404, headers: noStore })
  const ip = await getClientIp()
  const rl = await enforceRateLimit("google-places:ip", ip)
  if (!rl.ok) return fail(429, "rate_limited", rl.message, { "Retry-After": String(rl.retryAfterSec) })

  const { campsiteId } = await ctx.params
  const camp = await prisma.campsite.findFirst({ where: { id: campsiteId, status: "PUBLISHED" }, select: { googlePlaceId: true } })
  if (!camp) return new Response(null, { status: 404, headers: noStore })
  if (!camp.googlePlaceId) return new Response(null, { status: 204, headers: noStore })

  try {
    const d = await fetchPlaceDetails(camp.googlePlaceId)
    return Response.json(d, { headers: noStore })
  } catch (err) {
    if (err instanceof GoogleDisabledError) return new Response(null, { status: 404, headers: noStore })
    if (err instanceof GoogleLimitError) return fail(503, "limit", "Şu an gösterilemiyor.")
    console.error("[api/google-places]", err instanceof Error ? err.message : err)
    return fail(502, "upstream", "Şu an gösterilemiyor.")
  }
}
