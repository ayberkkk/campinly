# Aşama (h) — SEO + README — ekip sözleşmesi (bc / fr / cd)

Önce oku: `docs/PLAN.md` (§6 ekran 6, §8 h), `docs/HANDOFF.md`, `DESIGN.md`, `PRODUCT.md`, `AGENTS.md` (bu Next.js farklı: `node_modules/next/dist/docs/` — özellikle `app/api-reference/file-conventions/metadata/sitemap.md`, `robots.md`, `functions/generate-metadata.md`, `guides/json-ld` varsa).
Mevcut desenler: `app/kamp-alanlari/page.tsx` (liste, `generateMetadata`, `?il=` canonical), `lib/services/campsites.ts` (`searchCampsites`, `listProvincesWithCounts`, `listDistricts`, `"use cache"` örnekleri), `components/campsite/*` (kart, liste denetimleri, sayfalama), `components/landing/data.ts` (il nokta haritaları), `app/page.tsx` (JSON-LD enjeksiyonu: `JSON.stringify(x).replace(/</g, "\\u003c")`), `cacheComponents: true` (önbelleksiz veri Suspense içinde ya da `"use cache"` ile).

Kurallar: dev sunucusu lead'de **3100'de açık** (kendin başlatma, durdurma). **`next build` çalıştırma.** **Commit yok.** `npm install` yok. Arayüz dili Türkçe, "sen". Google verisi hiçbir yerde yok. Görseller yalnızca dekor (kamp fotoğrafı gibi sunulmaz).

---

## Kararlar (tartışma yok)

### İl ve ilçe sayfaları
- Rotalar: `/kamp-alanlari/[il]` ve `/kamp-alanlari/[il]/[ilce]` (slug'lar `Province.slug`, `District.slug`). Bilinmeyen slug → `notFound()` (Suspense dışında ya da proxy'siz 404 dönmesi için `generateMetadata`/sayfa gövdesinde, sayfa üst seviyesinde çözülmeli — Suspense içi `notFound` 200 döndürür; bu yüzden il/ilçe çözümü **önbellekli** ve sayfa kabuğunda await edilir).
- İçerik (yalnızca gerçek veri; uydurma metin yok):
  - H1: "Antalya kamp alanları" / "Kaş kamp alanları (Antalya)".
  - Kısa olgusal özet (veriden üretilir, şablon cümle): "Antalya'da 776 kayıtlı kamp ve karavan alanı var; 312'si ücretsiz, 140'ı karavana uygun. Puan ortalaması olan 54 alan." Sayı 0 olan parça cümleden düşer.
  - İl sayfasında ilçe bağlantıları (alan sayısıyla, çoktan aza); ilçe sayfasında üst il ve kardeş ilçeler.
  - Kamp listesi: mevcut kart bileşeni, sıralama puan (varsayılan), sayfalama (`?sayfa=`), 24/sayfa. Filtre çekmecesi YOK; "Bu ilde haritada gör" → `/harita?il=<slug>` ve "Filtrele" → `/kamp-alanlari?il=<slug>` bağlantıları.
  - İl nokta haritası (`components/landing/data.ts` il çizimleri yeniden kullanılır; yoksa atlanır).
  - Görünür ekmek kırıntısı: Ana sayfa › Kamp alanları › Antalya › Kaş.
- İndeksleme: il sayfası alan sayısı ≥1 ise `index`, 0 ise `noindex, follow`. İlçe sayfası ≥3 ise `index`, 1–2 ise `noindex, follow`, 0 ise 404. Sayfalamada 2+ sayfa `index` ama canonical kendisi (`?sayfa=N`), sayfa 1 canonical yalın yol.
- `/kamp-alanlari?il=x` (yalnızca il) canonical → `/kamp-alanlari/x`; `?il=x&ilce=y` (yalnızca bu ikisi) → `/kamp-alanlari/x/y`. Yönlendirme YOK (filtre kullanımı bozulmasın).
- İç bağlantılar il sayfasına: ana sayfa il carousel'i, kamp detayındaki il/ilçe bağlantıları, liste sayfasındaki il çipleri (varsa), harita çekmecesindeki "İle göre göz at" (varsa).
- Metadata: title "Antalya kamp alanları: 776 kamp ve karavan alanı" (sayı canlı), description olgusal özetin ilk cümlesi; OG title aynı.

### Kamp detayı JSON-LD
- `Campground` (+ `BreadcrumbList`) yalnızca PUBLISHED kampta. Alanlar: `name` (görünen ad, `campTitle`), `url` (mutlak, canonical), `geo` (`GeoCoordinates`), `address` (`PostalAddress`: `addressRegion` il, `addressLocality` ilçe, `addressCountry` "TR", `streetAddress` varsa), `telephone`/`url`(website → `sameAs` değil, `url` kanonik; website `sameAs` olarak) varsa, `isAccessibleForFree` (FREE→true, PAID→false, bilinmiyor→yok), `petsAllowed` (true/false, bilinmiyor→yok), `amenityFeature` (`LocationFeatureSpecification`, yalnızca değeri `true`/`false` olanlar; bilinmeyen yazılmaz), `aggregateRating` yalnızca site içi yorum sayısı ≥1 ise (`ratingValue` 1 ondalık, `reviewCount`, `bestRating` 5, `worstRating` 1), `image` yalnızca yayındaki üye fotoğrafı/kapak varsa (mutlak URL). `description` yoksa yazılmaz. Google verisi asla.
- Forum konu sayfası: `DiscussionForumPosting` (headline, author adı + profil URL'si, datePublished, `interactionStatistic` yanıt sayısı) — yalnızca yayında olan konu; silinmiş üye "Silinmiş üye", URL'siz.
- İl/ilçe sayfası: `BreadcrumbList` + `ItemList` (bu sayfadaki kampların URL'leri, `position`).
- Tüm JSON-LD tek yardımcıdan: `<JsonLd data={...} />` bileşeni (`components/seo/json-ld.tsx`, `<` kaçışı içinde).

### Site haritası ve robots
- `app/sitemap.ts`: tek dosya (toplam < 50k). İçerik: `/`, `/harita`, `/kamp-alanlari`, `/forum`, yasal sayfalar, il sayfaları (≥1 alan), ilçe sayfaları (≥3 alan), PUBLISHED kamp detayları (`lastModified` = `updatedAt`), forum kategorileri, yayındaki forum konuları (`lastModified` = son ileti). Herkese açık profiller (`/u/*`) **dahil değil** (gizlilik). Mutlak URL tabanı `NEXT_PUBLIC_SITE_URL`.
- `app/robots.ts`: `NEXT_PUBLIC_SITE_URL` `https://` ile başlamıyorsa (yerel/önizleme) `Disallow: /` ve sitemap yok. Aksi halde `Allow: /`, `Disallow: /admin`, `/api`, `/hesap`, `/bildirimler`, `/giris`, `/kayit`, `/sifremi-unuttum`, `/sifre-sifirla`, `/kamp-oner`, `/kamp/*/yorum`, `/kamp/*/fotograf`, `/forum/yeni` (+ diğer yazma sayfaları); `Sitemap: <site>/sitemap.xml`.
- Önbellek: sitemap verisi `"use cache"` + `cacheLife("hours")`.

### README
- `README.md` (Türkçe): proje özeti, gereksinimler, yerel kurulum (docker compose, `.env.example` kopyala — değerleri yazma, yalnızca anahtar adları), `npm run db:*` komutları, OSM/resmî veri içe aktarma komutları (`package.json`'daki gerçek komutlar), test/lint/typecheck, üretim dağıtımı (genel adımlar: env değişkenleri listesi ve anlamı, `npm run db:deploy`, `npm run build`, `lib/env.ts` üretim güvenlik denetimi ve `SKIP_ENV_VALIDATION` yalnızca derleme/yerel duman testi için), **yedekleme**: `pg_dump` (sıkıştırılmış, tarihli dosya, saklama süresi) ve MinIO `mc mirror` cron örnekleri + geri yükleme adımı. Atıflar (OSM ODbL, OpenFreeMap/OpenMapTiles). Gizli değer, parola, gerçek alan adı YAZMA (`docker-compose.prod.yml`, `.env` içeriği kopyalanmaz).

---

## bc — sahiplik
`lib/seo/*` (saf JSON-LD üreticileri + birim testleri), `lib/services/places.ts` (il/ilçe sayfa verisi), `app/sitemap.ts`, `app/robots.ts`, `README.md`, gerekiyorsa `lib/services/campsites.ts`'e küçük ekler (mevcut imzaları bozma).

### bc imzaları (fr bunlara göre yazar; değişirse buraya yaz)
```ts
// lib/services/places.ts  (server-only; "use cache" + cacheLife("hours"), etiket "places")
export type PlaceSummary = { total: number; free: number; caravan: number; rated: number }
export type ProvincePage = {
  province: { name: string; slug: string; plateCode: number }
  summary: PlaceSummary
  districts: { name: string; slug: string; count: number }[]   // count>0, çoktan aza, tr sıralı
}
export type DistrictPage = {
  province: { name: string; slug: string }
  district: { name: string; slug: string }
  summary: PlaceSummary
  siblings: { name: string; slug: string; count: number }[]    // aynı ildeki diğer ilçeler, count>0
}
export async function getProvincePage(slug: string): Promise<ProvincePage | null>   // bilinmeyen → null
export async function getDistrictPage(il: string, ilce: string): Promise<DistrictPage | null>
export function placeSummarySentence(name: string, s: PlaceSummary, locative: string): string // "Antalya'da ..." (locative ek bc üretir: tr ünlü uyumu + kesme işareti)
export function provinceLocative(name: string): string   // "Antalya'da", "Kars'ta", "Muş'ta"

// lib/seo/jsonld.ts (saf)
export function absoluteUrl(path: string): string
export function campgroundJsonLd(c: CampsiteDetail /* loadCampsiteBySlug'ın döndürdüğü yayındaki tip */): object
export function breadcrumbJsonLd(items: { name: string; path: string }[]): object
export function itemListJsonLd(paths: string[]): object
export function forumTopicJsonLd(t: { title: string; path: string; author: { name: string; path: string | null }; publishedAt: string; replyCount: number }): object
```
Kamp listesi için fr mevcut `searchCampsites({ il, ilce, sort: "rating", page, pageSize: 24 })` kullanır (alan adlarını `campsite-filters.ts`'ten doğrula).

## fr — sahiplik
`app/kamp-alanlari/[il]/page.tsx`, `app/kamp-alanlari/[il]/[ilce]/page.tsx`, `components/seo/*` (`json-ld.tsx`, `breadcrumbs.tsx`), `components/places/*`, JSON-LD'nin kamp detayına (`app/kamp/[slug]/page.tsx`) ve forum konu sayfasına eklenmesi, `app/kamp-alanlari/page.tsx` canonical güncellemesi, iç bağlantıların il sayfasına çevrilmesi (`province-carousel.tsx`, `detail-sections.tsx` ve bulduğun diğerleri). bc imzaları gelmeden önce aynı imzalarla sayfaları yazabilirsin; birleştirme lead'de.

## cd
İkisi bitince salt okunur inceleme: kalite + güvenlik (JSON-LD kaçışı, noindex/canonical doğruluğu, 404 davranışı, sitemap'te gizli/silinmiş içerik sızıntısı, `/u` sızıntısı, README'de gizli değer), CRITICAL/HIGH/MEDIUM/LOW.

## bc notu (teslim)
İmzalar aynen duruyor (`CampsiteDetail` gerçek tip adı). Ek dışa aktarımlar: `lib/services/places.ts` → `PLACES_TAG`, `PROVINCE_INDEX_MIN` (1), `DISTRICT_INDEX_MIN` (3), `listIndexablePlaces()`, `numberPossessive`, `formatCount`; `lib/seo/jsonld.ts` → `siteBase()`. Sayılar kamp listesiyle aynı koşul: PUBLISHED + konumu olan. `caravan` = `caravansAllowed = true`, `rated` = `ratingCount > 0`.

## bc notu (forum yeniden tasarımı: SEO katmanı)
- `forumTopicJsonLd` imzası genişledi: `{ title, path, categoryName, author, text, publishedAt, modifiedAt, replyCount, likeCount, comments[] }`. Google "Discussion forum" belgesine göre (2026-09 sürümü): zorunlu `author.name`, `datePublished`, `text|image|video` (yorumda da aynı); önerilen `author.url`, `comment`, `commentCount`, `dateModified`, `headline`, `url`, `interactionStatistic` (Comment/Like/View...), `isPartOf`. Çok sayfalı konuda `url` = 1. sayfa adresi; `text` yalnızca bu sayfada tam metin varsa. Yorum `url` = `<path>#g-<id>`. `forumPlainText(markdown, max)` ham metni üretir.
- Sitemap: yayında konusu olmayan forum kategorisi girmez; kategori `lastModified` = son konu etkinliği. Sitemap önbelleği `forum:index` etiketini de taşır (konu açma/silme/yanıt/düzenleme tazeler, beğeni tazelemez; yeniden üretim tembel).
- robots: `/forum/ara` (arama sonuçları) `/forum/yeni` gibi kapalı; sayfa ayrıca `noindex` olmalı. `/forum/ara` ve `/forum/yeni` proxy 404 kapısından muaf (`RESERVED_FORUM_SLUGS`); bu sluglarla kategori açılamaz.
- İl sayfası: `listTopicsByProvince(il, 5)` varsa "Forumda bu il" bölümü (tarama için düz bağlantılar).
