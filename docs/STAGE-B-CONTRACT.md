# Aşama (b) — Ekip sözleşmesi (bc / fr / cd)

Kapsam: il/ilçe sınırları + OSM içe aktarma + resmî JSON içe aktarma + kamp alanı harita/liste/filtre/yakınımdakiler/detay.
Önce oku: `docs/PLAN.md` (§2, §3, §6), `docs/STAGE-A-CONTRACT.md` (dosya sahipliği aynen geçerli), `DESIGN.md`, `AGENTS.md`.

Kurulu yeni paketler: `maplibre-gl@6`, `osmtogeojson`, `@types/geojson`. **`npm install` yalnızca bc.**
Dev sunucusu lead tarafından **3100'de çalışıyor** (HMR açık) — kendin başlatma, curl/tarayıcıyla onu kullan. **`next build` çalıştırma** (dev ile `.next` çakışır); build'i lead çalıştırır. Commit yok.

## bc — veri katmanı
### Scriptler
- `npm run import:boundaries` → Overpass'tan TR `admin_level=4` (il) ve `admin_level=6` (ilçe) sınırları, `osmtogeojson` ile poligon, `ST_Multi(ST_MakeValid(...))` + makul `ST_SimplifyPreserveTopology`; `Province.geom`/`District` upsert. İl eşleştirmesi seed'deki 81 il ile (isim normalizasyonu: İ/ı, "Afyon"→"Afyonkarahisar" vb.; `ref`/`ISO3166-2` etiketi `TR-07` gibi → plaka). `--save`/`--from-file` (dosyalar `data/cache/` altında, gitignore'da).
- `npm run import:osm` → PLAN §3 birebir: sorgu, eleme, tag→alan eşleme (saf fonksiyon + birim test), `(osmType, osmId)` upsert, `lockedFields` saygısı, `osmMissingSince`, `OsmImportRun` kaydı, il/ilçe `ST_Contains` (sınır yoksa en yakın il `ST_DWithin` 5 km fallback), mükerrer aday raporu (`ST_DWithin 200 m` + `similarity > 0.4`) konsola + `OsmImportRun.errors`/ayrı alan.
  - **nearSea / forested**: kamp alanı başına sorgu YAPMA. Toplu yap: aynı Overpass isteğinde `.c` kümesinin etrafındaki `way(around.c:1000)["natural"="coastline"]` ve `wr(around.c:200)["landuse"="forest"]`/`["natural"="wood"]` (`out geom`), geçici tablolara yükle, PostGIS ile hesapla (`ST_DWithin` coğrafi metre). Sorgu çok ağırsa ikiye böl. `lockedFields`'taysa dokunma.
  - Kibar kullanım: `User-Agent: Campinly-import/1.0` (kişisel bilgi koyma), 429/504 üstel geri çekilme, tek seferde makul timeout.
  - **Gerçekten çalıştır** ve sonuç sayılarını raporla. Seed'deki kamp alanlarıyla mükerrer adaylar çıkacak — beklenen; otomatik birleştirme yok.
- `npm run import:official` → `data/official-sites.json` (boş dizi `[]` + `data/official-sites.schema.json` + README'de örnek kayıt), Zod, `officialRef` upsert, `source=OFFICIAL`.
### Servisler (`lib/services/campsites.ts`, server-only) — fr bunlara karşı yazar
```ts
type Amenity = "water"|"electricity"|"shower"|"toilet"|"pets"|"nearSea"|"forested"
type CampsiteFilters = {
  il?: string; ilce?: string                 // slug
  fee?: "free"|"paid"
  tents?: boolean; caravans?: boolean
  amenities?: Amenity[]
  minRating?: 1|2|3|4|5
  q?: string                                  // isim araması (pg_trgm / ILIKE, Türkçe büyük/küçük harf)
  bbox?: [minLng, minLat, maxLng, maxLat]
  near?: { lat: number; lng: number; radiusKm?: number }   // varsayılan 50
  sort?: "rating"|"distance"|"reviews"|"name"   // distance yalnızca near varken
  page?: number; pageSize?: number            // varsayılan 1 / 24, max 60
}
parseCampsiteFilters(sp: Record<string, string | string[] | undefined>): CampsiteFilters  // URL ↔ filtre (Zod, hatalıyı yok say)
serializeCampsiteFilters(f: CampsiteFilters): URLSearchParams
searchCampsites(f): Promise<{ items: CampsiteListItem[]; total: number; page: number; pageSize: number }>
type CampsiteListItem = { id; slug; name; kind: "CAMP_SITE"|"CARAVAN_SITE"; lat; lng; province?: {name; slug}; district?: {name; slug};
  fee: "FREE"|"PAID"|"UNKNOWN"; amenities: Record<Amenity, boolean|null>; tentsAllowed; caravansAllowed;
  ratingAvg: number|null; ratingCount: number; reviewCount: number; stayCount: number; distanceKm?: number; coverPhotoUrl: string|null }
getCampsiteBySlug(slug): Promise<{ type: "found"; campsite: CampsiteDetail } | { type: "redirect"; slug: string } | { type: "notFound" }>
type CampsiteDetail = CampsiteListItem & { description; address; website; phone; openingHours; capacity; feeNote;
  source: "OSM"|"OFFICIAL"|"USER"; osmUrl: string|null;  // https://www.openstreetmap.org/{type}/{id}
  subRatings: { cleanliness; quiet; safety; scenery; access }  // ortalama|null
  ratingHistogram: [n1,n2,n3,n4,n5]
  recentReviews: Array<{ id; author: { username; displayName; image }; overall; body; visitedOn; stayType; helpfulCount; createdAt }>  // yayındaki ilk 10
  photos: Array<{ id; url; width; height; caption }>   // şimdilik boş olabilir
  relatedTopics: Array<{ id; slug; title; postCount; lastPostAt; categorySlug }>
  nearby: CampsiteListItem[]   // 25 km içinde en yakın 6
  updatedAt }
getMapPoints(): Promise<GeoJSON.FeatureCollection<Point, { id; slug; name; kind; fee; rating: number|null }>>  // tüm PUBLISHED, hafif
listProvincesWithCounts(): Promise<Array<{ name; slug; plateCode; count }>>
listDistricts(provinceSlug): Promise<Array<{ name; slug; count }>>
```
### API
- `GET /api/map/points` → `getMapPoints()`; `Cache-Control: public, s-maxage=300, stale-while-revalidate=3600`; ETag yeter.
- `GET /api/campsites?<filtre parametreleri>` → `searchCampsites` (harita gezinirken bbox, "yakınımdakiler" için near). Rate limit (genel okuma limiti, cömert).
- URL parametre adları (Türkçe, paylaşılabilir): `il, ilce, ucret=ucretsiz|ucretli, cadir=1, karavan=1, olanak=su,elektrik,dus,wc,evcil,deniz,orman (virgüllü), puan=4, q, bbox=lng,lat,lng,lat, yakin=lat,lng, yaricap=50, sirala=puan|mesafe|yorum|ad, sayfa`.
- Testler: tag eşleme, filtre parse/serialize, searchCampsites (DB'ye karşı: bbox, near/sıralama, amenity filtreleri), mükerrer aday sorgusu.

## fr — arayüz
Rotalar: `/` (tam ekran keşif haritası), `/kamp-alanlari` (liste ↔ harita, filtreler URL'de), `/kamp/[slug]` (detay; redirect tipinde `permanentRedirect`), `not-found`. Alt sekmede "Liste" artık `ready: true`. Ana sayfadaki il çipleri `/kamp-alanlari?il=<slug>` olur (gerçek sayılarla, `listProvincesWithCounts`).
Harita: MapLibre client component, `NEXT_PUBLIC_MAP_STYLE_URL` (vars. `https://tiles.openfreemap.org/styles/liberty`), GeoJSON source `cluster: true`, attribution kontrolü açık ve görünür ("© OpenStreetMap katkıcıları" + OpenFreeMap). Google verisi haritada YOK (zaten yok — öyle kalsın).
"Yakınımdaki kamplar": `navigator.geolocation` yalnızca kullanıcı butona basınca; reddedilirse nazik mesaj; konum sunucuya sadece `/api/campsites?yakin=` isteğinde gider, saklanmaz.
Yol tarifi: Google / Apple / Yandex Haritalar linkleri (`lib/ui/directions.ts`, saf fonksiyon).
Detay: başlık, foto alanı (boşsa güzel boş durum), puan özeti + alt puan çubukları + histogram, olanaklar, mini harita, yol tarifi, iletişim, "Burada kamp yaptım" ve favori butonları (aşama c/e'de bağlanacak — şimdilik görünür ama devre dışı + "yakında" ipucu, ya da hiç gösterme: tasarımcı kararı), son yorumlar (salt okunur), ilgili forum konuları, yakındaki kamplar, kaynak ve OSM atfı/"OSM'de düzenle" linki, `Campground` JSON-LD **aşama h'de** (şimdi ekleme).
