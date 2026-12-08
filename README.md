# Campinly

Türkiye kamp rehberi ve topluluğu (Next.js 16 · Prisma 7 · PostgreSQL/PostGIS · Auth.js v5). Bu README **aşama (a)** (altyapı, şema, seed, kimlik doğrulama) ve **aşama (b)** (veri içe aktarma, kamp alanı API'si) için.

## Kurulum (geliştirme)

```bash
cp .env.example .env            # AUTH_SECRET üret (aşağıda)
docker compose up -d            # yalnızca altyapı: postgis, minio (+bucket), mailpit
npm install
npm run db:generate             # Prisma istemcisi (lib/generated, gitignored)
npm run db:migrate              # migration'ları uygula
npm run db:seed                 # iller, kullanıcılar, ~20 kamp, forum
npm run dev                     # http://localhost:3100
```

### Port ve adresler

| Servis | Adres |
|---|---|
| Uygulama | http://localhost:3100 |
| Postgres/PostGIS | `localhost:5455` (`campinly` / `campinly`) |
| MinIO API / konsol | http://localhost:9010 / http://localhost:9011 (`campinly` / `campinly-secret`) |
| Mailpit (SMTP / arayüz) | `localhost:1035` / http://localhost:8035 |

### AUTH_SECRET

```bash
openssl rand -base64 32     # veya: npx auth secret
```
Üretimde en az 32 karakter olmalı ve `change-me` içermemeli; aksi halde uygulama açılışta durur.

## Dev hesapları (YALNIZCA geliştirme)

> Bu hesaplar herkesçe bilinen parolayla gelir. Seed yalnızca yerel veritabanında (`localhost`/`127.0.0.1`/`db`) çalışır; üretimde çalıştırmayın (`SEED_ALLOW_PRODUCTION=1` ve güçlü `SEED_PASSWORD` gerekir).

Parola (hepsi): `Campinly-Dev-2026!` (`SEED_PASSWORD` ile değiştirilebilir)

| E-posta | Kullanıcı adı | Rol |
|---|---|---|
| admin@campinly.local | admin | ADMIN |
| moderator@campinly.local | moderator | MODERATOR |
| ayse@campinly.local | kampci_ayse | MEMBER |
| mehmet@campinly.local | kampci_mehmet | MEMBER |
| zeynep@campinly.local | kampci_zeynep | MEMBER |

Seed verisindeki koordinatlar yaklaşık, olanak/ücret bilgileri örnektir; doğrulanmamıştır.

## Komutlar

| Komut | Açıklama |
|---|---|
| `npm run dev` / `build` / `start` | Next (port 3100); `build` önce Prisma istemcisini üretir |
| `npm run typecheck` / `lint` / `test` | Tip denetimi / ESLint / Vitest (DB ve Mailpit gerektiren entegrasyon testleri dahil) |
| `npm run db:migrate` | `prisma migrate dev` (yeni migration) |
| `npm run db:deploy` | `prisma migrate deploy` (üretim) |
| `npm run db:seed` | Idempotent seed |
| `npm run db:reset` | DB'yi sıfırla + seed (YIKICI, yalnızca dev) |
| `npm run db:studio` | Prisma Studio |
| `npm run import:boundaries` | OSM il/ilçe sınırları -> `Province.geom` / `District` (bkz. Aşama b) |
| `npm run import:osm` | OSM kamp alanları (`tourism=camp_site/caravan_site`) -> `Campsite` |
| `npm run import:official` | `data/official-sites.json` -> `Campsite` (`source=OFFICIAL`) |

## Docker ile uygulama (üretim benzeri)

```bash
docker compose --profile app up -d --build
```
`app` servisi `NODE_ENV=production` ile çalışır ve zayıf/varsayılan sırları reddeder: `.env` içinde `AUTH_SECRET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` ve `POSTGRES_PASSWORD` **varsayılan dışı** olmalı, `NEXT_PUBLIC_SITE_URL` `https://` olmalı. Compose, eksik sırlarda hata verir (`${VAR:?}`). Geliştirme varsayılanlarıyla (`http://localhost:3100`, `campinly` parolaları) `app` kasıtlı olarak açılmaz; `.env.example`'ı olduğu gibi kullanırsanız konteyner "güvensiz ayarlar" hatasıyla çıkar. Örnek üretim `.env`:

```env
NEXT_PUBLIC_SITE_URL=https://campinly.example
AUTH_SECRET=<openssl rand -base64 32 çıktısı>
POSTGRES_PASSWORD=<güçlü parola>
S3_ACCESS_KEY=<rastgele>
S3_SECRET_KEY=<rastgele, uzun>
TRUST_PROXY_HEADER=x-real-ip
```

MinIO resmî imajları artık yayınlanmadığından Chainguard imajı (digest ile sabit) kullanılır; Mailpit ve aws-cli sürüm etiketiyle sabitlidir.

## İstemci IP'si ve ters vekil (`TRUST_PROXY_HEADER`)

Rate limit IP'ye göre çalışır. İstemci başlıkları sahte gönderebileceğinden **varsayılan `none`**: hiçbir başlığa güvenilmez ve tüm istekler tek kovada toplanır. Uygulama güvenilir bir ters vekilin arkasındaysa vekilin yazdığı başlığı seçin:

| Değer | Ne okunur |
|---|---|
| `none` | hiçbir şey (`unknown`) |
| `x-real-ip` | başlık değeri (vekil istemci değerini ezmeli) |
| `x-forwarded-for` | **sağdan ilk** giriş (en yakın vekilin eklediği; soldakiler sahtedir). Tek vekil varsayımı |
| `cf-connecting-ip` | Cloudflare'in yazdığı başlık |

nginx örneği:

```nginx
location / {
    proxy_pass http://127.0.0.1:3100;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;                 # TRUST_PROXY_HEADER=x-real-ip
    proxy_set_header X-Forwarded-For $remote_addr;           # istemcininkini ezer (zincirleme yok)
    proxy_set_header X-Forwarded-Proto $scheme;
}
```
IPv6 adresleri /64 önekine indirgenir.

## Güvenlik notları

- **Server Actions ve origin:** Next, Server Action isteklerinde `Origin` ile `Host`/`X-Forwarded-Host` eşleşmesini zorunlu kılar. Ters vekil `Host`/`X-Forwarded-Host` değerini korumuyorsa veya birden çok alan adı kullanıyorsanız `next.config.ts` içine ekleyin:
  ```ts
  experimental: { serverActions: { allowedOrigins: ["campinly.example", "www.campinly.example"] } }
  ```
- **Auth.js:** `AUTH_URL` (Docker'da otomatik `NEXT_PUBLIC_SITE_URL`) ve `AUTH_SECRET` zorunlu; Google için geri dönüş: `{SITE_URL}/api/auth/callback/google`.
- Güvenlik başlıkları `next.config.ts` içinde (nosniff, DENY, `frame-ancestors 'none'`, HSTS yalnızca üretimde, jetonlu sayfalarda `no-referrer`). Tam nonce'lu CSP harita ile gelecek.
- Parolalar argon2id; e-posta jetonları yalnızca sha256 özetiyle saklanır (doğrulama 24 sa, sıfırlama 1 sa, tek kullanım).
- Hata kodları: `lib/auth/error-codes.ts` (`/giris?error=` değerleri).

## Aşama (b): veri içe aktarma, kamp alanı API'si

Ham Overpass yanıtları `data/cache/` altına yazılır (gitignore'da); `--from-file` ile ağsız yeniden çalıştırılabilir.
Çalıştırma sırası **önemli**: önce seed, sonra sınırlar, sonra kamp alanları (il/ilçe ataması sınırlara bağlı).

```bash
npm run db:seed                              # iller (+ örnek veri)
npm run import:boundaries -- --save          # 81 il + ~974 ilçe sınırı (~3 dk; Overpass 502/504'te kendiliğinden tekrar dener)
npm run import:osm -- --save                 # ~2400 kamp + kıyı/orman verisi (~6 dk)
npm run import:official                      # data/official-sites.json (boş [] olabilir)
```

| Bayrak | Anlamı |
|---|---|
| `--save` | Ham Overpass yanıtını `data/cache/` altına da kaydet |
| `--from-file` | Ağa çıkma, `data/cache/` altındaki kayıtlardan çalış (`import:osm`: `--from-file=dosya.json` ile kamp dosyası seçilebilir) |
| `--skip-geo` (osm) | nearSea/forested hesaplama (kıyı/orman sorguları yok) |
| `--dry-run` (osm, official) | Veritabanına yazma, yalnızca sayıları göster / dosyayı doğrula |
| `--force` (osm) | Yarım kalmış (RUNNING) çalışma kaydı olsa da başla |
| `--file=yol.json` (official) | Başka bir resmî kaynak dosyası |

Ortam: `OVERPASS_URL` (vars. `https://overpass-api.de/api/interpreter`). İstemci `User-Agent: Campinly-import/1.0` gönderir (kişisel bilgi yok); 429/5xx/zaman aşımında üstel geri çekilme uygulanır. Tek seferde tek istek; art arda çok sık çalıştırmayın.

### Yeniden çalıştırma (güvenli, idempotent)
- Anahtar `(osmType, osmId)`. Değişmeyen kayıt yazılmaz; yalnızca **değişen ve `lockedFields`'ta olmayan** alanlar güncellenir. Slug, durum, yorum/foto/Google eşleşmesi/sayaçlar asla değişmez.
- `lockedFields` değerleri: eşlenen alan adları (`name`, `fee`, `hasWater`, …), `location`, `provinceId`, `districtId`, `nearSea`, `forested`. Admin bir alanı elle düzelttiğinde buraya yazılır (aşama f).
- Bu çalışmada hiç gelmeyen OSM kayıtları silinmez: `osmMissingSince` işaretlenir (geri gelirse temizlenir). Gelen kayıt sayısı mevcutların yarısından azsa (kısmi yanıt şüphesi) işaretleme atlanır.
- `MERGED` kayıtlar güncellenmez. Eleme kuralları (`access=private|no`, `group_only=yes`, `disused:*`/`abandoned:*`) yeni kayıt oluşturmaz; mevcut bir kayıt sonradan elenirse **dokunulmaz**, `OsmImportRun.errors.skippedButExisting` altında raporlanır.
- Her çalışma bir `OsmImportRun` satırı yazar. `errors` JSON alanı: `{ errors[], counts, skippedReasons, skippedButExisting[], geo{…}, coverage{…}, duplicateCandidates[] }`.
- **Mükerrer adaylar** (200 m içinde ve ad benzerliği > 0.4; Türkçe harfler katlanır): konsola ve `OsmImportRun.errors.duplicateCandidates`'a yazılır. Otomatik birleştirme yoktur (admin ekranı aşama f). Sorgu: `lib/geo/duplicates.ts`.

### nearSea / forested nasıl hesaplanıyor
OSM'de doğrudan etiket yok. İçe aktarma, kamp kümesi etrafında **toplu** Overpass sorguları yapar (kamp başına istek yok): `natural=coastline` 1 km, `landuse=forest` / `natural=wood` 200 m. Sonuçlar geçici PostGIS tablolarına yüklenip `ST_DWithin` (coğrafi metre) ile hesaplanır: kıyı çizgisine ≤ 1 km -> `nearSea=true`; orman poligonunun içinde ya da ≤ 200 m -> `forested=true`; aksi halde `false`. Göl kıyısı "deniz" sayılmaz. `lockedFields`'ta olan kayıtlara dokunulmaz. Bu **tahmin**dir (OSM'deki orman kapsamı eksik olabilir).

### Resmî kaynak dosyası (`data/official-sites.json`)
Zod ile doğrulanır (`lib/validation/official-sites.ts`; editör desteği için `data/official-sites.schema.json`). Hatalıysa hiçbir şey yazılmaz. `ref` kalıcı kimliktir (`Campsite.officialRef`, upsert anahtarı); değiştirmeyin. Alanlar belirtilmezse `null` (bilinmiyor) kalır.

```json
[
  {
    "ref": "ktb:antalya-ornek-kamp",
    "name": "Örnek Orman Kampı",
    "lat": 36.5412,
    "lng": 30.5521,
    "kind": "CAMP_SITE",
    "description": "Çam ormanı içinde, 40 çadır kapasiteli kamp alanı.",
    "address": "Çıralı Mah., Kemer / Antalya",
    "website": "https://example.gov.tr/kamp",
    "phone": "+90 242 000 00 00",
    "openingHours": "Mayıs-Ekim",
    "capacity": 40,
    "fee": "PAID",
    "feeNote": "Kişi başı 150 TL",
    "hasWater": true, "hasElectricity": false, "hasShower": true, "hasToilet": true,
    "petsAllowed": true, "tentsAllowed": true, "caravansAllowed": false,
    "nearSea": false, "forested": true,
    "photos": [
      { "file": "data/official-photos/ornek-kamp-1.jpg", "credit": "Foto: Örnek Kurum", "license": "CC BY 4.0" }
    ],
    "sourceNote": "Kültür ve Turizm Bakanlığı belgeli tesis listesi, 2026"
  }
]
```
`photos` isteğe bağlıdır: **yalnızca yerel dosyalar** (`data/official-photos/<ad>.jpg|png|webp`, uzak URL yok), `credit` ve `license` zorunlu. Dosyalar `lib/images.ts` hattından geçer (EXIF/GPS dahil tüm metadata silinir, WebP 320/800/1600 üretilir, MinIO'ya yüklenir), `Photo(source=OFFICIAL)` olarak kaydedilir; **listedeki ilk fotoğraf kapak** olur (`Campsite.coverPhotoId`, kilitli değilse). Aynı dosya tekrar yüklenmez (anahtar içerik özetinden). `website` yalnızca http/https olmalı (kullanıcı adı/parola içeremez). İl/ilçe sınırlardan otomatik atanır. Yakınında benzer adlı OSM kaydı varsa mükerrer aday olarak konsola yazılır.

### API
- `GET /api/map/points[?filtreler]` — `/api/campsites` ile AYNI filtre parametreleri (`sayfa/boyut/sirala` yok sayılır), en çok 5000 nokta, tek çağrıda hafif GeoJSON. Özellikler: `id, slug, name, kind, fee, rating` (+ `cover`: 320 px URL, yalnızca kapak fotoğrafı olanlarda; yoksa alan yazılmaz). `yakin` yoksa `public, s-maxage=60, stale-while-revalidate=300` + ETag/304; `yakin` varsa `private, no-store`. Gövde ve ETag işlem içinde 60 sn önbelleklenir.
- `GET /api/campsites?…` — liste/arama. Parametreler: `il, ilce, ucret=ucretsiz|ucretli, cadir=1, karavan=1, olanak=su,elektrik,dus,wc,evcil,deniz,orman, puan=1..5, q, bbox=lng,lat,lng,lat, yakin=lat,lng, yaricap=km, sirala=puan|mesafe|yorum|ad, sayfa, boyut (en çok 60)`. Hatalı parametre yok sayılır. `yakin` (kullanıcı konumu) varsa `private, no-store`; yoksa `public, s-maxage=60`.
- Okuma limiti: önce işlem içi ucuz sayaç (10 sn'de 120/IP), sonra Postgres sayacı IP başına 300 istek/dk (`api:read:ip`). `TRUST_PROXY_HEADER` ayarlı değilse IP bilinmez ve tüm ziyaretçiler paylaşımlı, geniş bir kovaya (6000/dk) düşer.
- Servisler: `lib/services/campsites.ts` (server-only); URL <-> filtre dönüşümü `lib/services/campsite-filters.ts` (istemciden de import edilebilir). İsim araması Türkçe katlamalıdır (`Çıralı` = `cirali` = `ÇIRALI`, `İğneada` = `igneada`) ve `Campsite_name_fold_trgm_idx` ifade indeksini kullanır.

### Fotoğraflar
- `Photo.source`: `USER` (üye yüklemesi, `uploaderId` zorunlu: kodda + DB CHECK), `OFFICIAL` (resmî kaynak, `credit`+`license`), `ADMIN`. `Campsite.coverPhotoId` boş olabilir.
- Kapak çözümleme (liste `coverPhotoUrl`, harita `cover`, detay): önce `coverPhotoId` (yayındaysa), yoksa en yeni YAYINDAKİ **üye** fotoğrafı. Detay `photos[]`: kapak, resmî/yönetici, üye (yeni önce); her öğede `source, credit, license, isCover, url (1600), thumbUrl (320)` — resmî fotoğrafın `credit`'i arayüzde gösterilmelidir.
- `Photo.variants` şekli (kesin): `{ "320": "<key>", "800": "<key>", "1600": "<key>" }`; `storageKey` = 1600 anahtarı; URL = `publicUrl(key)`. Üretim: `lib/images.ts` (`processImage` saf, `storeImage` MinIO'ya yazar): `rotate()` + tüm metadata silinir + WebP; en çok 15 MB, 60 MP; yalnızca JPEG/PNG/WebP.
- Başka site fotoğrafı/scraping/Wikimedia YOK; yalnızca üye yüklemeleri ve kendi sağladığımız resmî/yönetici görselleri.

### Önbellek ve yönlendirme
- `getCampsiteBySlug` Next `use cache` ile önbelleklenir (`cacheLife('minutes')`, etiket `campsite:<slug>`, `campsiteTag(slug)`). Yorum/foto/düzenleme sonrası `revalidateTag(campsiteTag(slug), "max")` çağrılmalıdır (aşama c). Önbelleksiz yükleyici: `loadCampsiteBySlug`.
- `proxy.ts`: `GET /kamp/:slug` için gerçek HTTP durumu: bilinmeyen/yayında olmayan -> **404**, `CampsiteRedirect`/MERGED -> **308** kanonik slug, büyük harf/sondaki eğik çizgi -> 308 küçük harfli kanonik yol. Arama ~60 sn bellekte tutulur (`lib/campsite-gate.ts`); DB hatasında istek sayfaya geçer (sayfa içi `notFound`/`permanentRedirect` yedekleri duruyor).
- CSP: `next.config.ts` (nonce'suz; `script-src 'unsafe-inline'`, geliştirmede ek olarak `'unsafe-eval'`; harita için `worker-src blob:`, OpenFreeMap + MinIO adresleri `img-src/connect-src`'de). `NEXT_PUBLIC_MAP_STYLE_URL` başka bir sağlayıcıya (ör. MapTiler) çevrilirse kaynağı otomatik eklenir. Ters vekil olmadan üretimde `TRUST_PROXY_HEADER=none` ise açılışta uyarı verilir; üretim compose varsayılanı `x-real-ip`.

### Veri kaynağı ve lisans (ODbL)
Kamp alanları ve idari sınırlar **© OpenStreetMap katkıcıları**, [ODbL](https://opendatacommons.org/licenses/odbl/) lisanslıdır. Atıf gereklidir: harita üzerinde "© OpenStreetMap katkıcıları" görünür olmalı, kamp detayında kaynak ve "OSM'de düzenle" bağlantısı verilmelidir (`osmUrl`), site genelinde "Veri kaynakları ve atıflar" sayfasında lisans belirtilmelidir. Türetilmiş veritabanını paylaşırsanız ODbL paylaşım koşulları geçerlidir. Google verisi bu veri katmanında kullanılmaz.

### Veri uyarıları
- OSM'deki kayıtların çoğu **adsız** (ilk içe aktarmada 2403 kaydın 1659'u "İsimsiz kamp alanı"); bunlar tek çadır yeri/izlenen noktalar da olabilir. Arayüzde ilçe adıyla birlikte gösterin.
- Olanaklar üç durumludur: `true` / `false` / `null` (= bilinmiyor). OSM'de çoğu alan boştur (ör. içme suyu ~%19, elektrik ~%7, duş ~%7, tuvalet ~%4 dolu); `null`'ı "yok" diye göstermeyin.
- Varsayılanlar: yalnızca `tourism=caravan_site` -> `caravansAllowed=true` (açıkça `no` değilse). `tentsAllowed` yalnızca `tents` etiketinden gelir; etiket yoksa `null` (bilinmiyor) kalır. `fee=donation` -> `FREE` + not "Bağışa dayalı"; `charge` varsa `PAID` + `feeNote`.
- Birçok mükerrer var: aynı yer hem düğüm hem alan olarak girilmiş olabilir ve seed örnek kayıtlarıyla çakışır; bunlar rapora düşer, otomatik birleşmez.
- İl/ilçe sınırları ~30-60 m sadeleştirilmiştir; kıyıdaki noktalar için en yakın il (≤ 5 km) / ilçe (≤ 2 km) yedeği vardır. `data/provinces.json` dışında kalan Yunan adaları vb. sınırlar atlanır.

## Yapı (özet)

`auth.ts`/`auth.config.ts` (Auth.js), `proxy.ts` (yönlendirme + KVKK rıza kapısı), `lib/authz.ts` (`can()`), `lib/actions/auth.ts` (server action'lar), `lib/services/*`, `lib/geo/*` (tipli PostGIS SQL), `prisma/` (şema + migration), `scripts/seed.ts`, `docs/` (plan ve sözleşme).
