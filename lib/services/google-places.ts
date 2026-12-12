import "server-only"
import { getEnv } from "@/lib/env"
import { prisma } from "@/lib/db"

/**
 * Google Places (New) istemcisi (aşama g). Kutu bayrakla kapalı başlar (`GOOGLE_PLACES_ENABLED`).
 * Kurallar:
 * - Google içeriği (puan, yorum metni) ASLA veritabanına yazılmaz; yalnızca çağrı sayacı (`GooglePlacesUsage`).
 * - Her dış çağrıdan önce günlük limit atomik olarak rezerve edilir (`reserveCall`); limit doluysa çağrı yapılmaz.
 * - Yanıt yalnızca kısa süreli (≤ `MEM_TTL_MS`) işlem içi önbellekte tutulur.
 * - Alan maskesi sabit: gereksiz alan istenmez (faturalama + veri asgarisi).
 */

const API = "https://places.googleapis.com/v1"
const TIMEOUT_MS = 6000
export const MEM_TTL_MS = 60_000
const MEM_MAX = 200

export const DETAILS_FIELD_MASK = "id,rating,userRatingCount,reviews,googleMapsUri"
export const SEARCH_FIELD_MASK = "places.id,places.displayName,places.formattedAddress,places.location"
export const ID_ONLY_FIELD_MASK = "id"

/** Google yer kimlikleri `ChIJ...` biçimindedir; yol/başlık enjeksiyonuna karşı sıkı doğrulama. */
const PLACE_ID_RE = /^[A-Za-z0-9_-]{10,200}$/
export const isValidPlaceId = (s: string): boolean => PLACE_ID_RE.test(s)

export class GoogleDisabledError extends Error {
  constructor() {
    super("Google kutusu kapalı")
    this.name = "GoogleDisabledError"
  }
}
export class GoogleLimitError extends Error {
  constructor() {
    super("Günlük Google çağrı limiti doldu")
    this.name = "GoogleLimitError"
  }
}
export class GoogleUpstreamError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
    this.name = "GoogleUpstreamError"
  }
}

export type GoogleReview = {
  authorName: string
  authorUrl: string | null
  /** Yazarın Google profil fotoğrafı (yalnızca Google'ın kendi alan adı kabul edilir). */
  authorPhotoUrl: string | null
  rating: number
  relativeTime: string
  /** Google'dan geldiği gibi; kesilmez, değiştirilmez. */
  text: string
}
export type GooglePlaceDetails = {
  rating: number | null
  ratingCount: number
  mapsUrl: string | null
  reviews: GoogleReview[]
}
export type GoogleCandidate = { placeId: string; name: string; address: string | null; lat: number; lng: number }

export const isGoogleConfigured = (): boolean => {
  const e = getEnv()
  return e.GOOGLE_PLACES_ENABLED && !!e.GOOGLE_PLACES_API_KEY
}

const dayDate = (now = new Date()) => new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`)

export type CallKind = "details" | "adminDetails" | "textSearch"

/**
 * Tür başına günlük tavan: kullanıcıya dönük Details çağrıları (`details`) toplam limitin yalnızca (limit − yedek) kısmına
 * kadar rezerve edebilir; yönetim (`textSearch`, `adminDetails` = yenileme betiği) tam limite kadar. Böylece anonim trafik
 * yönetim/bakım çağrılarını aç bırakamaz.
 */
export function callCap(kind: CallKind, limit: number, reserveEnv?: number): number {
  if (kind !== "details") return Math.max(0, limit)
  const reserve = Math.min(Math.max(0, reserveEnv ?? Math.max(1, Math.floor(limit * 0.1))), limit)
  return Math.max(0, limit - reserve)
}

/**
 * Bir dış çağrıyı rezerve eder: bugünkü toplam < tür tavanı ise ilgili sayacı tek SQL ifadesiyle artırır (yarış yok).
 * Tavan doluysa `blockedByLimit` artar ve `GoogleLimitError` fırlatır.
 */
export async function reserveCall(kind: CallKind, now = new Date()): Promise<void> {
  const env = getEnv()
  const cap = callCap(kind, env.GOOGLE_PLACES_DAILY_LIMIT, env.GOOGLE_PLACES_ADMIN_RESERVE)
  const date = dayDate(now)
  const rows =
    kind !== "textSearch"
      ? await prisma.$queryRaw<{ date: Date }[]>`
          INSERT INTO "GooglePlacesUsage" ("date", "detailsCalls", "textSearchCalls", "blockedByLimit")
          SELECT ${date}::date, 1, 0, 0 WHERE ${cap}::int > 0
          ON CONFLICT ("date") DO UPDATE SET "detailsCalls" = "GooglePlacesUsage"."detailsCalls" + 1
          WHERE "GooglePlacesUsage"."detailsCalls" + "GooglePlacesUsage"."textSearchCalls" < ${cap}::int
          RETURNING "date"`
      : await prisma.$queryRaw<{ date: Date }[]>`
          INSERT INTO "GooglePlacesUsage" ("date", "detailsCalls", "textSearchCalls", "blockedByLimit")
          SELECT ${date}::date, 0, 1, 0 WHERE ${cap}::int > 0
          ON CONFLICT ("date") DO UPDATE SET "textSearchCalls" = "GooglePlacesUsage"."textSearchCalls" + 1
          WHERE "GooglePlacesUsage"."detailsCalls" + "GooglePlacesUsage"."textSearchCalls" < ${cap}::int
          RETURNING "date"`
  if (rows.length > 0) return
  await prisma.googlePlacesUsage.upsert({
    where: { date },
    create: { date, blockedByLimit: 1 },
    update: { blockedByLimit: { increment: 1 } },
  })
  throw new GoogleLimitError()
}

type Fetcher = typeof fetch
let fetcher: Fetcher = (...a) => fetch(...a)
/** Testler için. */
export function __setFetcher(f: Fetcher | null): void {
  fetcher = f ?? ((...a) => fetch(...a))
}

async function call(path: string, init: { method: "GET" | "POST"; mask: string; body?: unknown }): Promise<unknown> {
  const key = getEnv().GOOGLE_PLACES_API_KEY
  if (!key) throw new GoogleDisabledError()
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS)
  try {
    const res = await fetcher(`${API}${path}`, {
      method: init.method,
      headers: {
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": init.mask,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: ctl.signal,
      cache: "no-store",
    })
    if (!res.ok) throw new GoogleUpstreamError(`Google yanıtı ${res.status}`, res.status)
    return await res.json()
  } catch (err) {
    if (err instanceof GoogleUpstreamError) throw err
    throw new GoogleUpstreamError(err instanceof Error && err.name === "AbortError" ? "Google zaman aşımı" : "Google'a ulaşılamadı")
  } finally {
    clearTimeout(t)
  }
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null
const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null)
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null)

/** Yalnızca https ve Google alan adları: sunucu yanıtındaki bağlantılar işaretlemeye güvenle konur. */
const GOOGLE_HOST_RE = /(^|\.)(google\.com|googleusercontent\.com|goo\.gl|g\.co|g\.page)$/i
function safeGoogleUrl(v: unknown): string | null {
  const s = str(v)
  if (!s) return null
  try {
    const u = new URL(s)
    return u.protocol === "https:" && GOOGLE_HOST_RE.test(u.hostname) ? u.toString() : null
  } catch {
    return null
  }
}

export function parseDetails(json: unknown): GooglePlaceDetails {
  const j = isRec(json) ? json : {}
  const reviews: GoogleReview[] = []
  for (const r of Array.isArray(j.reviews) ? j.reviews : []) {
    if (!isRec(r)) continue
    const text = isRec(r.text) ? str(r.text.text) : null
    const rating = num(r.rating)
    const a = isRec(r.authorAttribution) ? r.authorAttribution : {}
    if (!text || rating === null) continue
    reviews.push({
      authorName: str(a.displayName) ?? "Google kullanıcısı",
      authorUrl: safeGoogleUrl(a.uri),
      authorPhotoUrl: ((u) => (u && new URL(u).hostname === "lh3.googleusercontent.com" ? u : null))(safeGoogleUrl(a.photoUri)),
      rating,
      relativeTime: str(r.relativePublishTimeDescription) ?? "",
      text,
    })
  }
  return { rating: num(j.rating), ratingCount: Math.max(0, Math.trunc(num(j.userRatingCount) ?? 0)), mapsUrl: safeGoogleUrl(j.googleMapsUri), reviews }
}

export function parseCandidates(json: unknown): GoogleCandidate[] {
  const j = isRec(json) ? json : {}
  const out: GoogleCandidate[] = []
  for (const p of Array.isArray(j.places) ? j.places : []) {
    if (!isRec(p)) continue
    const id = str(p.id)
    const loc = isRec(p.location) ? p.location : {}
    const lat = num(loc.latitude)
    const lng = num(loc.longitude)
    if (!id || !isValidPlaceId(id) || lat === null || lng === null) continue
    out.push({ placeId: id, name: (isRec(p.displayName) ? str(p.displayName.text) : null) ?? "(adsız)", address: str(p.formattedAddress), lat, lng })
  }
  return out
}

const mem = new Map<string, { at: number; value: GooglePlaceDetails }>()
/** Aynı yer için eşzamanlı önbellek kaçaklarında tek rezerv + tek dış çağrı. */
const inflight = new Map<string, Promise<GooglePlaceDetails>>()
export const __clearMemCache = () => {
  mem.clear()
  inflight.clear()
}

/** Place Details (New). Sıra: bayrak → önbellek → limit rezervi → çağrı. Sonuç DB'ye yazılmaz. */
export async function fetchPlaceDetails(placeId: string, now = Date.now()): Promise<GooglePlaceDetails> {
  if (!isGoogleConfigured()) throw new GoogleDisabledError()
  if (!isValidPlaceId(placeId)) throw new GoogleUpstreamError("Geçersiz yer kimliği")
  const hit = mem.get(placeId)
  if (hit && now - hit.at < MEM_TTL_MS) return hit.value
  const pending = inflight.get(placeId)
  if (pending) return pending
  const p = (async () => {
    await reserveCall("details", new Date(now))
    const value = parseDetails(await call(`/places/${encodeURIComponent(placeId)}?languageCode=tr`, { method: "GET", mask: DETAILS_FIELD_MASK }))
    if (mem.size >= MEM_MAX) mem.delete(mem.keys().next().value as string)
    mem.set(placeId, { at: now, value })
    return value
  })().finally(() => inflight.delete(placeId))
  inflight.set(placeId, p)
  return p
}

/** Text Search: yönetimde aday listesi için (kamp adı + konum yanlılığı). */
export async function searchPlaceCandidates(query: string, lat: number, lng: number): Promise<GoogleCandidate[]> {
  if (!isGoogleConfigured()) throw new GoogleDisabledError()
  await reserveCall("textSearch")
  const json = await call("/places:searchText", {
    method: "POST",
    mask: SEARCH_FIELD_MASK,
    body: {
      textQuery: query.slice(0, 200),
      languageCode: "tr",
      regionCode: "TR",
      pageSize: 5,
      locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: 3000 } },
    },
  })
  return parseCandidates(json)
}

/** Yer kimliği yenileme: yalnızca `id` alanı (en ucuz SKU). `null` = Google bu kimliği artık tanımıyor (404). */
export async function refreshPlaceId(placeId: string): Promise<string | null> {
  if (!isGoogleConfigured()) throw new GoogleDisabledError()
  if (!isValidPlaceId(placeId)) return null
  await reserveCall("adminDetails")
  try {
    const j = await call(`/places/${encodeURIComponent(placeId)}`, { method: "GET", mask: ID_ONLY_FIELD_MASK })
    const id = isRec(j) ? str(j.id) : null
    if (!id || !isValidPlaceId(id)) throw new GoogleUpstreamError("Beklenmeyen yanıt")
    return id
  } catch (err) {
    if (err instanceof GoogleUpstreamError && err.status === 404) return null
    throw err
  }
}
