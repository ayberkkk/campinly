import { Pool } from "pg"
import { RateLimiterPostgres, RateLimiterRes } from "rate-limiter-flexible"
import { createHash } from "node:crypto"
import { headers } from "next/headers"

/**
 * Postgres destekli rate limit (rate-limiter-flexible). Sayaçlar `rate_limit`
 * tablosunda tutulur (Prisma migration'ı oluşturur), yeniden başlatmada kaybolmaz.
 *
 * Kullanım (sonraki aşamalar):
 *   const r = await enforceRateLimit("review:create", userId)
 *   if (!r.ok) return { ok: false, message: r.message }
 */

export type RateLimitPreset = {
  /** Pencere içinde izin verilen nokta (istek) sayısı. */
  points: number
  /** Pencere süresi (sn). */
  durationSec: number
  /** Aşıldığında ek bekleme (sn); verilmezse pencere bitene dek. */
  blockSec?: number
}

export const RATE_LIMITS = {
  // Kimlik doğrulama
  "auth:register:ip": { points: 8, durationSec: 60 * 60 },
  "auth:register:email": { points: 3, durationSec: 60 * 60 },
  "auth:login:ip": { points: 40, durationSec: 15 * 60 },
  /** Yalnızca BAŞARISIZ girişlerde tüketilir (IP+e-posta). */
  "auth:login:fail": { points: 6, durationSec: 15 * 60, blockSec: 15 * 60 },
  "auth:resend:ip": { points: 10, durationSec: 60 * 60 },
  /** Kayıt denemesi başına yeni kod isteği. */
  "auth:resend:id": { points: 3, durationSec: 60 * 60 },
  /** Tek kod için deneme; yeni kod istenince sıfırlanır. */
  "auth:code:try": { points: 5, durationSec: 10 * 60 },
  /** Aynı hesap için günlük yanlış kod. */
  "auth:code:user": { points: 50, durationSec: 24 * 60 * 60 },
  "auth:reset:ip": { points: 10, durationSec: 60 * 60 },
  "auth:reset:email": { points: 3, durationSec: 60 * 60 },
  "auth:verify:ip": { points: 30, durationSec: 60 * 60 },
  "auth:resetconfirm:ip": { points: 30, durationSec: 60 * 60 },
  // Sonraki aşamalar (kullanıcı veya IP anahtarlı)
  "review:create": { points: 5, durationSec: 60 * 60 },
  "review:edit": { points: 20, durationSec: 60 * 60 },
  "review:reply": { points: 20, durationSec: 60 * 60 },
  "review:vote": { points: 60, durationSec: 60 * 60 },
  "forum:topic": { points: 5, durationSec: 60 * 60 },
  "forum:post": { points: 20, durationSec: 60 * 60 },
  /** Herkese açık, önbelleksiz forum araması. IP bilinmiyorsa (TRUST_PROXY_HEADER=none) genel kova kullanılır. */
  "forum:search:ip": { points: 30, durationSec: 60 },
  "forum:search:global": { points: 300, durationSec: 60 },
  /** Beğeni ve konu takibi. */
  "forum:like": { points: 60, durationSec: 60 * 60 },
  /** Silme, sabitleme, kilitleme (moderasyon dahil). */
  "forum:mod": { points: 120, durationSec: 60 * 60 },
  /** Profil ve bildirim tercihi güncelleme. */
  "profile:update": { points: 30, durationSec: 60 * 60 },
  "photo:upload": { points: 30, durationSec: 60 * 60 },
  // Hesap güvenliği ve KVKK (kullanıcı anahtarlı)
  /** Şifre değiştirme / belirleme bağlantısı isteme: her deneme (yanlış mevcut şifre dahil) sayılır. */
  "account:password": { points: 5, durationSec: 60 * 60 },
  "account:avatar": { points: 10, durationSec: 60 * 60 },
  "account:export": { points: 5, durationSec: 60 * 60 },
  "account:delete": { points: 3, durationSec: 60 * 60 },
  "report:create": { points: 20, durationSec: 60 * 60 },
  /** Yönetim eylemleri (moderasyon, kullanıcı yönetimi; aktör anahtarlı). Kaza/otomasyon freni, toplu işlem tek nokta sayılır. */
  "admin:action": { points: 300, durationSec: 60 * 60 },
  "campsite:suggest": { points: 5, durationSec: 24 * 60 * 60 },
  /** Var olan kampın bilgisini tamamlama/düzeltme. */
  "campsite:edit": { points: 20, durationSec: 24 * 60 * 60 },
  /** "Burası benim işletmem" başvurusu. */
  "claim:submit": { points: 5, durationSec: 24 * 60 * 60 },
  "google-places:ip": { points: 10, durationSec: 60 * 60 },
  // Herkese açık okuma API'leri (harita noktaları, kamp listesi). Cömert; IP bilinmiyorsa genel kova.
  "api:read:ip": { points: 300, durationSec: 60 },
  "api:read:global": { points: 6000, durationSec: 60 },
} as const satisfies Record<string, RateLimitPreset>

export type RateLimitName = keyof typeof RATE_LIMITS

const globalForRl = globalThis as unknown as {
  rlPool?: Pool
  rlLimiters?: Map<string, RateLimiterPostgres>
}

/** Postgres anahtar sütunu 255 karakter; uzun anahtarlar (ör. ip|e-posta) özetlenir. */
function normKey(key: string): string {
  return key.length > 200 ? "h:" + createHash("sha256").update(key).digest("hex") : key
}

function getPool(): Pool {
  if (!globalForRl.rlPool) {
    const connectionString = process.env.DATABASE_URL
    if (!connectionString) throw new Error("DATABASE_URL tanımlı değil")
    globalForRl.rlPool = new Pool({ connectionString, max: 4 })
    globalForRl.rlPool.on("error", (err) => console.error("[rate-limit] pool error", err))
  }
  return globalForRl.rlPool
}

function getLimiter(name: RateLimitName, preset: RateLimitPreset = RATE_LIMITS[name]): RateLimiterPostgres {
  globalForRl.rlLimiters ??= new Map()
  let limiter = globalForRl.rlLimiters.get(name)
  if (!limiter) {
    limiter = new RateLimiterPostgres({
      storeClient: getPool(),
      storeType: "pool",
      tableName: "rate_limit",
      // Tablo Prisma migration'ı ile oluşur.
      tableCreated: true,
      keyPrefix: name,
      points: preset.points,
      duration: preset.durationSec,
      blockDuration: "blockSec" in preset && preset.blockSec ? preset.blockSec : 0,
      clearExpiredByTimeout: true,
    })
    globalForRl.rlLimiters.set(name, limiter)
  }
  return limiter
}

export type RateLimitResult =
  | { ok: true; remaining: number }
  | { ok: false; retryAfterSec: number; message: string }

function tooMany(retryAfterSec: number): RateLimitResult {
  const minutes = Math.ceil(retryAfterSec / 60)
  const wait = retryAfterSec < 90 ? `${Math.max(1, retryAfterSec)} saniye` : `${minutes} dakika`
  return {
    ok: false,
    retryAfterSec,
    message: `Çok fazla deneme yaptın. Lütfen yaklaşık ${wait} sonra tekrar dene.`,
  }
}

/**
 * Bir nokta tüketir. Limit aşıldıysa ok:false döner.
 * Depolama (DB) hatasında varsayılan olarak fail-open: hata loglanır, istek geçer
 * (kullanılabilirlik öncelikli). Daha sıkı istenirse `failClosed: true`.
 */
export async function enforceRateLimit(
  name: RateLimitName,
  key: string,
  opts: { points?: number; failClosed?: boolean } = {},
): Promise<RateLimitResult> {
  try {
    const res = await getLimiter(name).consume(normKey(key), opts.points ?? 1)
    return { ok: true, remaining: res.remainingPoints }
  } catch (err) {
    if (err instanceof RateLimiterRes) {
      return tooMany(Math.max(1, Math.ceil(err.msBeforeNext / 1000)))
    }
    console.error(`[rate-limit] ${name} depolama hatası`, err)
    return opts.failClosed ? tooMany(60) : { ok: true, remaining: 0 }
  }
}

/** Tüketmeden mevcut durumu okur (ör. başarısız giriş sayacı kontrolü). */
export async function peekRateLimit(name: RateLimitName, key: string): Promise<RateLimitResult> {
  try {
    const res = await getLimiter(name).get(normKey(key))
    const limit = RATE_LIMITS[name]
    if (res && res.remainingPoints <= 0) {
      return tooMany(Math.max(1, Math.ceil(res.msBeforeNext / 1000)))
    }
    return { ok: true, remaining: res ? res.remainingPoints : limit.points }
  } catch (err) {
    console.error(`[rate-limit] ${name} okuma hatası`, err)
    return { ok: true, remaining: 0 }
  }
}

/** Sayacı sıfırlar (ör. başarılı giriş sonrası). */
export async function resetRateLimit(name: RateLimitName, key: string): Promise<void> {
  try {
    await getLimiter(name).delete(normKey(key))
  } catch (err) {
    console.error(`[rate-limit] ${name} silme hatası`, err)
  }
}

// ---------------------------------------------------------------------------
// İstemci IP'si
// ---------------------------------------------------------------------------

/** IPv6 için /64 önekine indirger (adres döndürerek limit aşmayı zorlaştırır). */
export function normalizeIp(raw: string): string {
  let ip = raw.trim()
  if (ip.startsWith("::ffff:") && ip.includes(".")) ip = ip.slice(7)
  if (!ip || ip.length > 64) return "unknown"
  if (ip.includes(":")) {
    const parts = ip.split(":")
    if (parts.length >= 4) return parts.slice(0, 4).join(":") + "::/64"
  }
  return ip
}

export type TrustProxyHeader = "none" | "x-forwarded-for" | "x-real-ip" | "cf-connecting-ip"

export function trustProxyHeader(): TrustProxyHeader {
  const v = (process.env.TRUST_PROXY_HEADER ?? "none").trim().toLowerCase()
  return v === "x-forwarded-for" || v === "x-real-ip" || v === "cf-connecting-ip" ? v : "none"
}

/**
 * İstemci IP'sini başlıklardan çıkarır (TEK yer; auth.ts ve action'lar bunu kullanır).
 *
 * Güven modeli: istemci başlıkları sahte gönderebilir. Bu yüzden yalnızca TRUST_PROXY_HEADER
 * ile adı verilen başlık okunur ve bu, uygulamanın önündeki GÜVENİLİR ters vekilin
 * kendisinin yazdığı/eklediği başlık olmalıdır:
 *   - none (varsayılan): hiçbir başlığa güvenilmez, IP "unknown" (tek kova; güvenli ama kaba).
 *   - x-real-ip / cf-connecting-ip: değer olduğu gibi alınır (vekil istemci değerini EZMELİ).
 *   - x-forwarded-for: SAĞDAN ilk giriş alınır (en yakın vekilin eklediği). Soldaki girişler
 *     istemciden gelebilir ve sahtedir. Tek vekil varsayımı: arada CDN+nginx gibi iki vekil
 *     varsa sağdaki giriş CDN IP'si olur; bu durumda cf-connecting-ip/x-real-ip tercih edin.
 */
export function ipFromHeaders(h: Pick<Headers, "get">, mode: TrustProxyHeader = trustProxyHeader()): string {
  if (mode === "none") return "unknown"
  const raw = h.get(mode)
  if (!raw) return "unknown"
  if (mode === "x-forwarded-for") {
    const last = raw.split(",").pop()
    return last ? normalizeIp(last) : "unknown"
  }
  return normalizeIp(raw)
}

export async function getClientIp(): Promise<string> {
  try {
    return ipFromHeaders(await headers())
  } catch {
    // İstek bağlamı dışında (script/test)
    return "unknown"
  }
}
