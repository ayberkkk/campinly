import { beforeEach, describe, expect, it, vi } from "vitest"

const queryRaw = vi.fn()
const upsert = vi.fn()
vi.mock("@/lib/db", () => ({ prisma: { $queryRaw: (...a: unknown[]) => queryRaw(...a), googlePlacesUsage: { upsert: (...a: unknown[]) => upsert(...a) } } }))
const env = { GOOGLE_PLACES_ENABLED: true, GOOGLE_PLACES_API_KEY: "test-key", GOOGLE_PLACES_DAILY_LIMIT: 5 }
vi.mock("@/lib/env", () => ({ getEnv: () => env }))

import { __clearMemCache, __setFetcher, callCap, fetchPlaceDetails, GoogleDisabledError, GoogleLimitError, GoogleUpstreamError, isValidPlaceId, parseCandidates, parseDetails, refreshPlaceId, reserveCall, searchPlaceCandidates } from "./google-places"

const PID = "ChIJN1t_tDeuEmsRUsoyG83frY4"
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })

beforeEach(() => {
  queryRaw.mockReset().mockResolvedValue([{ date: new Date() }])
  upsert.mockReset()
  __clearMemCache()
  __setFetcher(null)
  env.GOOGLE_PLACES_ENABLED = true
  env.GOOGLE_PLACES_API_KEY = "test-key"
  env.GOOGLE_PLACES_DAILY_LIMIT = 5
})

describe("isValidPlaceId", () => {
  it("gerçek kimliği kabul eder, yol/başlık enjeksiyonunu reddeder", () => {
    expect(isValidPlaceId(PID)).toBe(true)
    for (const bad of ["", "kisa", "../places", "a/b/c/d/e/f/g/h", "ChIJ abc def ghi", "x".repeat(201)]) expect(isValidPlaceId(bad)).toBe(false)
  })
})

describe("parseDetails", () => {
  it("yorum metnini değiştirmeden alır; yalnızca Google alan adlı https bağlantıları kalır", () => {
    const d = parseDetails({
      rating: 4.6,
      userRatingCount: 120,
      googleMapsUri: "https://maps.google.com/?cid=1",
      reviews: [
        { rating: 5, relativePublishTimeDescription: "2 ay önce", text: { text: "  Harika\n\nyer  " }, authorAttribution: { displayName: "Ali", uri: "https://www.google.com/maps/contrib/1", photoUri: "https://lh3.googleusercontent.com/a" } },
        { rating: 1, text: { text: "x" }, authorAttribution: { displayName: "Veli", uri: "javascript:alert(1)", photoUri: "https://evil.example/a.png" } },
        { rating: 3, text: {} },
        { text: { text: "puansız" } },
      ],
    })
    expect(d.rating).toBe(4.6)
    expect(d.ratingCount).toBe(120)
    expect(d.mapsUrl).toBe("https://maps.google.com/?cid=1")
    expect(d.reviews).toHaveLength(2)
    expect(d.reviews[0]).toMatchObject({ authorName: "Ali", text: "  Harika\n\nyer  ", relativeTime: "2 ay önce", authorUrl: "https://www.google.com/maps/contrib/1" })
    expect(d.reviews[1]).toMatchObject({ authorUrl: null, authorPhotoUrl: null })
  })
  it("beklenmeyen biçimde çökmez", () => {
    expect(parseDetails(null)).toEqual({ rating: null, ratingCount: 0, mapsUrl: null, reviews: [] })
    expect(parseDetails({ googleMapsUri: "http://maps.google.com/" }).mapsUrl).toBeNull()
  })
})

describe("parseCandidates", () => {
  it("geçersiz kimlik ve konumsuz adayları eler", () => {
    const r = parseCandidates({
      places: [
        { id: PID, displayName: { text: "Kamp" }, formattedAddress: "Kaş", location: { latitude: 36.2, longitude: 29.6 } },
        { id: "../x", location: { latitude: 1, longitude: 1 } },
        { id: PID + "2", displayName: { text: "Konumsuz" } },
      ],
    })
    expect(r).toEqual([{ placeId: PID, name: "Kamp", address: "Kaş", lat: 36.2, lng: 29.6 }])
  })
})

describe("fetchPlaceDetails", () => {
  it("bayrak kapalıysa ya da anahtar yoksa hiç çağrı yapmaz", async () => {
    const f = vi.fn()
    __setFetcher(f as unknown as typeof fetch)
    env.GOOGLE_PLACES_ENABLED = false
    await expect(fetchPlaceDetails(PID)).rejects.toBeInstanceOf(GoogleDisabledError)
    env.GOOGLE_PLACES_ENABLED = true
    env.GOOGLE_PLACES_API_KEY = ""
    await expect(fetchPlaceDetails(PID)).rejects.toBeInstanceOf(GoogleDisabledError)
    expect(f).not.toHaveBeenCalled()
    expect(queryRaw).not.toHaveBeenCalled()
  })

  it("sabit alan maskesi ve anahtar başlığıyla çağırır; sonucu kısa süre önbellekler (ikinci çağrı limit düşmez)", async () => {
    const f = vi.fn(async () => ok({ rating: 4, userRatingCount: 3, reviews: [] }))
    __setFetcher(f as unknown as typeof fetch)
    const a = await fetchPlaceDetails(PID, 1_000)
    const b = await fetchPlaceDetails(PID, 2_000)
    expect(b).toBe(a)
    expect(f).toHaveBeenCalledTimes(1)
    expect(queryRaw).toHaveBeenCalledTimes(1)
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`https://places.googleapis.com/v1/places/${PID}?languageCode=tr`)
    expect((init.headers as Record<string, string>)["X-Goog-FieldMask"]).toBe("id,rating,userRatingCount,reviews,googleMapsUri")
    expect((init.headers as Record<string, string>)["X-Goog-Api-Key"]).toBe("test-key")
    // TTL dolunca yeniden çağırır.
    await fetchPlaceDetails(PID, 1_000 + 61_000)
    expect(f).toHaveBeenCalledTimes(2)
  })

  it("günlük limit doluysa Google'a gitmez ve engellenen sayacını artırır", async () => {
    queryRaw.mockResolvedValue([])
    const f = vi.fn()
    __setFetcher(f as unknown as typeof fetch)
    await expect(fetchPlaceDetails(PID)).rejects.toBeInstanceOf(GoogleLimitError)
    expect(f).not.toHaveBeenCalled()
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { blockedByLimit: { increment: 1 } } }))
  })

  it("Google hatasını ve ağ hatasını GoogleUpstreamError yapar; geçersiz kimlikte çağrı yok", async () => {
    __setFetcher((async () => new Response("", { status: 403 })) as typeof fetch)
    await expect(fetchPlaceDetails(PID)).rejects.toMatchObject({ name: "GoogleUpstreamError", status: 403 })
    __setFetcher((async () => {
      throw new Error("boom")
    }) as typeof fetch)
    await expect(fetchPlaceDetails(PID)).rejects.toBeInstanceOf(GoogleUpstreamError)
    queryRaw.mockClear()
    await expect(fetchPlaceDetails("../x")).rejects.toBeInstanceOf(GoogleUpstreamError)
    expect(queryRaw).not.toHaveBeenCalled()
  })
})

describe("searchPlaceCandidates / refreshPlaceId", () => {
  it("Text Search sabit maske ve konum yanlılığıyla POST eder", async () => {
    const f = vi.fn(async () => ok({ places: [] }))
    __setFetcher(f as unknown as typeof fetch)
    await searchPlaceCandidates("Kamp Kaş", 36.2, 29.6)
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe("https://places.googleapis.com/v1/places:searchText")
    expect(init.method).toBe("POST")
    expect((init.headers as Record<string, string>)["X-Goog-FieldMask"]).toBe("places.id,places.displayName,places.formattedAddress,places.location")
    expect(JSON.parse(init.body as string)).toMatchObject({ textQuery: "Kamp Kaş", locationBias: { circle: { center: { latitude: 36.2, longitude: 29.6 } } } })
  })
  it("yenileme yalnızca id ister; 404 → null", async () => {
    const f = vi.fn(async () => ok({ id: "ChIJyeniKimlik12345" }))
    __setFetcher(f as unknown as typeof fetch)
    expect(await refreshPlaceId(PID)).toBe("ChIJyeniKimlik12345")
    expect(((f.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<string, string>)["X-Goog-FieldMask"]).toBe("id")
    __setFetcher((async () => new Response("", { status: 404 })) as typeof fetch)
    expect(await refreshPlaceId(PID)).toBeNull()
  })
})

describe("callCap / reserveCall tür tavanı", () => {
  it("kullanıcı Details çağrıları yönetim yedeğini kullanamaz; yönetim tam limite kadar", () => {
    expect(callCap("details", 500)).toBe(450) // varsayılan %10
    expect(callCap("details", 500, 50)).toBe(450)
    expect(callCap("details", 500, 0)).toBe(500)
    expect(callCap("details", 5, 99)).toBe(0)
    expect(callCap("textSearch", 500, 50)).toBe(500)
    expect(callCap("adminDetails", 500, 50)).toBe(500)
    expect(callCap("details", 0)).toBe(0)
  })
  it("SQL'e tür tavanı parametre olarak gider", async () => {
    env.GOOGLE_PLACES_DAILY_LIMIT = 100
    ;(env as Record<string, unknown>).GOOGLE_PLACES_ADMIN_RESERVE = 30
    await reserveCall("details")
    await reserveCall("textSearch")
    await reserveCall("adminDetails")
    const caps = queryRaw.mock.calls.map((c) => (c as unknown[]).slice(1).filter((v) => typeof v === "number"))
    expect(caps[0]).toEqual([70, 70])
    expect(caps[1]).toEqual([100, 100])
    expect(caps[2]).toEqual([100, 100])
    delete (env as Record<string, unknown>).GOOGLE_PLACES_ADMIN_RESERVE
  })
})

describe("eşzamanlı önbellek kaçakları", () => {
  it("aynı yer için tek rezerv ve tek dış çağrı paylaşılır; Details isteği languageCode=tr taşır", async () => {
    const f = vi.fn(async () => ok({ rating: 4, userRatingCount: 1, reviews: [] }))
    __setFetcher(f as unknown as typeof fetch)
    const [a, b, c] = await Promise.all([fetchPlaceDetails(PID, 1), fetchPlaceDetails(PID, 1), fetchPlaceDetails(PID, 1)])
    expect(b).toBe(a)
    expect(c).toBe(a)
    expect(f).toHaveBeenCalledTimes(1)
    expect(queryRaw).toHaveBeenCalledTimes(1)
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe(`https://places.googleapis.com/v1/places/${PID}?languageCode=tr`)
  })
  it("hata sonrası bekleyen kayıt temizlenir (sonraki çağrı yeniden dener)", async () => {
    __setFetcher((async () => new Response("", { status: 500 })) as typeof fetch)
    await expect(fetchPlaceDetails(PID, 1)).rejects.toBeInstanceOf(GoogleUpstreamError)
    const f = vi.fn(async () => ok({ reviews: [] }))
    __setFetcher(f as unknown as typeof fetch)
    await fetchPlaceDetails(PID, 2)
    expect(f).toHaveBeenCalledTimes(1)
  })
})
