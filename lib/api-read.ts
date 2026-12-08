import "server-only"
import { createHash } from "node:crypto"
import { getClientIp, enforceRateLimit } from "@/lib/rate-limit"

/**
 * Herkese açık okuma API'leri için ortak yardımcılar: cömert rate limit + ETag/304.
 * IP güvenilir vekil başlığından gelmiyorsa ("unknown", tek kova) paylaşılan, çok daha geniş
 * bir genel kova kullanılır; böylece geliştirmede/yanlış yapılandırmada tüm ziyaretçiler birbirini kısıtlamaz.
 *
 * Postgres sayacından ÖNCE işlem içi ucuz bir pencere sayacı çalışır (IP başına), aşırı yükte DB'ye gitmeden keser.
 */
const MEM_WINDOW_MS = 10_000
const MEM_MAX_PER_WINDOW = 120 // 10 sn'de 120 istek/IP; Postgres limiti (300/dk) ayrıca geçerli
const globalForMem = globalThis as unknown as { readMem?: Map<string, { start: number; n: number }> }

function memLimited(ip: string): boolean {
  const m = (globalForMem.readMem ??= new Map())
  const now = Date.now()
  if (m.size > 5000) for (const [k, v] of m) if (now - v.start > MEM_WINDOW_MS) m.delete(k)
  const e = m.get(ip)
  if (!e || now - e.start > MEM_WINDOW_MS) {
    m.set(ip, { start: now, n: 1 })
    return false
  }
  e.n++
  // Bilinmeyen IP tek ortak kovadır: ona çok daha geniş pencere ver.
  return e.n > (ip === "unknown" ? MEM_MAX_PER_WINDOW * 20 : MEM_MAX_PER_WINDOW)
}

function tooMany(message: string, retryAfterSec: number): Response {
  return Response.json({ error: "rate_limited", message }, { status: 429, headers: { "Retry-After": String(retryAfterSec), "Cache-Control": "no-store" } })
}

export async function checkReadRateLimit(): Promise<Response | null> {
  const ip = await getClientIp()
  if (memLimited(ip)) return tooMany("Çok fazla istek. Lütfen biraz sonra tekrar dene.", 10)
  const r = ip === "unknown" ? await enforceRateLimit("api:read:global", "all") : await enforceRateLimit("api:read:ip", ip)
  if (r.ok) return null
  return tooMany(r.message, r.retryAfterSec)
}

function etagResponse(request: Request, text: string, etag: string, cacheControl: string): Response {
  const headers = { "Cache-Control": cacheControl, ETag: etag }
  const inm = request.headers.get("if-none-match")
  if (inm && inm.split(",").some((t) => t.trim() === etag || t.trim() === "*")) return new Response(null, { status: 304, headers })
  return new Response(text, { status: 200, headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } })
}

/** JSON gövdesi + zayıf ETag; If-None-Match eşleşirse 304. */
export function jsonWithEtag(request: Request, body: unknown, cacheControl: string): Response {
  const text = JSON.stringify(body)
  return etagResponse(request, text, `W/"${createHash("sha1").update(text).digest("base64url").slice(0, 27)}"`, cacheControl)
}

/** Hazır serileştirilmiş gövde + hazır ETag (önbellekten). */
export function preparedJson(request: Request, text: string, etag: string, cacheControl: string): Response {
  return etagResponse(request, text, etag, cacheControl)
}
