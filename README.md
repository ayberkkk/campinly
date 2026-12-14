# Campinly

Türkiye için kamp ve karavan alanı rehberi ve topluluğu. Kamp alanlarını harita ve listede keşfet, filtrele; yorum, puan, fotoğraf ve forum ile deneyimini paylaş. Arayüz Türkçedir.

Teknoloji: Next.js 16 (Cache Components) · React 19 · Prisma 7 · PostgreSQL + PostGIS · Auth.js v5 · MinIO (S3 uyumlu) · MapLibre GL.

Kamp verisi OpenStreetMap katkıcılarından ve resmî kaynaklardan gelir; yerler Campinly üyeleri tarafından yorumlanır. Google puanı/yorumu yalnızca bayrakla açılan, ayrı bir kutuda gösterilir (aşağıda "Google kutusu"); harita, liste, arama ve JSON-LD'de Google verisi yoktur. Görseller yalnızca dekordur.

## Gereksinimler

- Node.js 24 (Dockerfile `node:24-alpine`) ve npm
- Docker + Docker Compose (PostGIS, MinIO, Mailpit için)
- `openssl` (gizli anahtar üretmek için; isteğe bağlı)

## Yerel kurulum

```bash
cp .env.example .env            # yerel varsayılanlar çalışır; AUTH_SECRET'i aşağıdaki gibi üret
docker compose up -d            # altyapı: db (PostGIS), minio (+ bucket), mailpit
npm install
npm run db:generate             # Prisma istemcisi (lib/generated, gitignore'da)
npm run db:migrate              # migration'ları uygula
npm run db:seed                 # iller, örnek kullanıcılar, örnek kamp ve forum verisi
npm run dev                     # http://localhost:3100
```

`.env.example` içindeki yerel geliştirme değerleri yalnızca kendi makinen içindir. Port ve geliştirme hesapları `docker-compose.yml` ile `scripts/seed.ts` içinde tanımlıdır; seed yalnızca yerel veritabanında çalışır (üretimde çalıştırma).

`AUTH_SECRET` üret (üretimde en az 32 karakter olmalı):

```bash
openssl rand -base64 32     # veya: npx auth secret
```

### Ortam değişkenleri (yalnızca adlar ve anlamları)

Değerler `.env` dosyasında tutulur; depoya girmez. Şema ve doğrulama: `lib/env.ts`.

| Değişken | Anlamı |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Kanonik site adresi (sitemap, robots, JSON-LD, e-posta bağlantıları, OAuth dönüşü). Derleme anında gömülür |
| `NEXT_PUBLIC_MAP_STYLE_URL` | MapLibre stil adresi (varsayılan OpenFreeMap). Derleme anında gömülür |
| `TRUST_PROXY_HEADER` | İstemci IP'sinin okunacağı başlık: `none`, `x-real-ip`, `x-forwarded-for`, `cf-connecting-ip` |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DB_PORT` | Compose'taki PostGIS servisi |
| `DATABASE_URL` | Uygulamanın veritabanı bağlantısı |
| `AUTH_SECRET` | Auth.js oturum anahtarı |
| `AUTH_TRUST_HOST` | Ters vekil arkasında Host başlığına güven |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google ile giriş (boşsa düğme gizlenir) |
| `SMTP_URL`, `MAIL_FROM` | E-posta gönderimi |
| `MAILPIT_SMTP_PORT`, `MAILPIT_UI_PORT` | Yerel Mailpit portları |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_FORCE_PATH_STYLE` | S3 uyumlu depolama |
| `S3_PUBLIC_URL` | Tarayıcıya verilen herkese açık görsel taban adresi |
| `MINIO_PORT`, `MINIO_CONSOLE_PORT` | Yerel MinIO portları |
| `NEW_USER_LINK_THRESHOLD` | Bu kadar onaylı gönderisi olmayan üyeler bağlantı paylaşamaz |
| `OVERPASS_URL` | OSM içe aktarma için Overpass adresi |
| `GOOGLE_PLACES_ENABLED`, `GOOGLE_PLACES_API_KEY`, `GOOGLE_PLACES_DAILY_LIMIT`, `GOOGLE_PLACES_ADMIN_RESERVE` | Google kutusu (varsayılan kapalı; aşağıda "Google kutusu") |
| `APP_PORT`, `APP_SMTP_URL`, `APP_S3_ENDPOINT` | Docker `app` servisi (profil: `app`) |
| `SKIP_ENV_VALIDATION` | Yalnızca derleme / yerel duman testi; üretim çalışma zamanında KULLANMA |

## Komutlar

| Komut | Açıklama |
|---|---|
| `npm run dev` / `build` / `start` | Next (port 3100); `build` önce Prisma istemcisini üretir |
| `npm run typecheck` | TypeScript tip denetimi |
| `npm run lint` | ESLint |
| `npm test` | Vitest (DB ve Mailpit gerektiren entegrasyon testleri dahil; önce `docker compose up -d`) |
| `npm run db:generate` | Prisma istemcisini üret |
| `npm run db:migrate` | `prisma migrate dev` (yeni migration, geliştirme) |
| `npm run db:deploy` | `prisma migrate deploy` (üretim) |
| `npm run db:seed` | Idempotent seed |
| `npm run db:badges` | Rozet geri doldurma |
| `npm run db:seed:moderation` | Moderasyon örnek verisi |
| `npm run db:reset` | DB'yi sıfırla + seed (YIKICI, yalnızca yerel) |
| `npm run db:studio` | Prisma Studio |
| `npm run import:boundaries` | OSM il/ilçe sınırları -> `Province.geom` / `District` |
| `npm run import:osm` | OSM kamp alanları (`tourism=camp_site/caravan_site`) -> `Campsite` |
| `npm run refresh:google-place-ids` | Eşleşmiş Google yer kimliklerini yenile (yalnızca `id` alanı, günlük limite sayılır; varsayılan KURU ÇALIŞTIRMA, yazmak için `-- --apply`; `--max=200 --older-than-days=30`) |
| `npm run import:official` | `data/official-sites.json` -> `Campsite` (`source=OFFICIAL`) |
| `npm run import:info` | `data/camp-info.json`: işletme sitelerinden derlenen bilgiler, gizlenecek kayıtlar, ölü web adresleri. Önizler; yazmak için `-- --uygula` |

İçe aktarma sırası önemlidir: seed, sonra sınırlar, sonra kamp alanları. Ayrıntılar ve bayraklar aşağıda "Veri içe aktarma" bölümünde.

```bash
npm run db:seed
npm run import:boundaries -- --save
npm run import:osm -- --save
npm run import:official
```

## SEO

- `app/sitemap.ts`: ana sayfa, harita, liste, forum, yasal sayfalar, kamp içeren iller (>=1 alan), ilçeler (>=3 alan), yayındaki kamp detayları, forum kategorileri ve yayındaki konular. Üye profilleri (`/u/*`) herkese açık sayfalardır ama site haritasına konmaz. Veri `"use cache"` + saatlik yenilenir (etiketler: `places`, `sitemap`).
- `app/robots.ts`: `NEXT_PUBLIC_SITE_URL` `https://` ile başlamıyorsa (yerel/önizleme) her şeyi kapatır ve sitemap vermez. Üretimde yönetim, API, hesap ve yazma sayfalarını kapatır, `sitemap.xml` adresini bildirir. `NEXT_PUBLIC_SITE_URL` derleme anında gömüldüğü için üretim imajı gerçek `https://` adresiyle derlenmelidir.
- JSON-LD üreticileri: `lib/seo/jsonld.ts` (saf, birim testli). Yalnızca bilinen veri yazılır; bilinmeyen (`null`) alanlar çıktıda yer almaz.
- İl/ilçe sayfa verisi: `lib/services/places.ts`.

## Üretim dağıtımı

Genel adımlar (alan adı, sır ve sunucu ayrıntıları bu depoda tutulmaz):

1. `.env` dosyasını üretim değerleriyle oluştur (`bash scripts/env-uret.sh https://alanadi.com` parolaları üretir, anahtarları sorar). Yukarıdaki tabloda şu değişkenler üretimde zorunlu ve varsayılan dışı olmalıdır: `NEXT_PUBLIC_SITE_URL` (`https://`), `AUTH_SECRET` (>= 32 karakter), `POSTGRES_PASSWORD` / `DATABASE_URL` parolası, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, gerçek `SMTP_URL` ve `MAIL_FROM`. Ters vekil arkasındaysan `TRUST_PROXY_HEADER`'ı vekilin yazdığı başlığa ayarla.
2. Veritabanı şemasını uygula: `npm run db:deploy` (Docker profilinde `migrate` servisi bunu yapar).
3. Derle ve çalıştır: `npm run build` ardından `npm run start`, ya da `docker compose --profile app up -d --build`.
4. İlk kurulumda temel veriyi ve kampları yükle. `db:seed` üretimde çalıştırılmaz (örnek hesap açar); yerine `db:seed:base`:
   ```bash
   R="docker compose --profile app run --rm migrate npm run"
   $R db:seed:base && $R import:boundaries && $R import:osm && $R import:official && $R db:seed:blog
   ```
   Forumun ilk konuları ("Campinly ekibi" hesabıyla, `content/forum/*.md`): `$R db:seed:forum`. Tekrar çalıştırılabilir, var olanı atlar.
5. Yönetici hesabı: `$R admin:create -- eposta@ornek.com` (şifreyi bir kez yazdırır).
6. Ters vekil (örnek: `deploy/nginx-campinly.conf`, ardından certbot) ve yedekleme zamanlamasını kur.

Güvenlik denetimi: `lib/env.ts` içindeki `productionProblems` üretimde zayıf/varsayılan `AUTH_SECRET`, S3 anahtarları, veritabanı parolası ve `https://` olmayan `NEXT_PUBLIC_SITE_URL` değerlerini reddeder; uygulama bu durumda açılmaz. `SKIP_ENV_VALIDATION=1` bu denetimi gevşetir: yalnızca Docker derlemesi ve yerel duman testi içindir, canlı çalışan süreçte tanımlama.

Docker `app` servisi `NODE_ENV=production` ile çalışır; compose eksik sırlarda hata verir (`${VAR:?}`). MinIO imajı (digest ile sabit), Mailpit ve aws-cli sürüm etiketiyle sabitlidir.

## Yedekleme ve geri yükleme

Yedeklenecekler: PostgreSQL veritabanı ve MinIO bucket'ı (üye fotoğrafları). Aşağıdaki örnekler genel kalıptır; kullanıcı, veritabanı, bucket ve dizin adlarını kendi ortamına göre uyarla. Parolaları komut satırına yazma: `~/.pgpass`, ortam değişkeni veya `mc alias` kaydı kullan.

### PostgreSQL (`pg_dump`)

Sıkıştırılmış, tarihli dosya (custom biçim zaten sıkıştırır):

```bash
# Compose içindeki db servisinden
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -Z 9' \
  > /yedekler/campinly/db-$(date +%F).dump
```

Saklama süresi: 14 günlük günlük + 8 haftalık yedek öner; en az 14 gün tut.

```bash
find /yedekler/campinly -name 'db-*.dump' -mtime +14 -delete
```

Cron örneği (her gün 03:15, `crontab -e`; `%` karakterleri cron'da kaçırılmalıdır):

```cron
15 3 * * * cd /opt/campinly && docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -Z 9' > /yedekler/campinly/db-$(date +\%F).dump && find /yedekler/campinly -name 'db-*.dump' -mtime +14 -delete
```

### MinIO (`mc mirror`)

```bash
# Bir kez: bağlantı takma adı (anahtarlar ortamdan/dosyadan; komuta düz yazma)
mc alias set campinly "$S3_ENDPOINT" "$S3_ACCESS_KEY" "$S3_SECRET_KEY"

# Bucket'ı yedek dizinine aynala (silinenleri de yansıtmaz; --remove ekleme)
mc mirror --overwrite campinly/"$S3_BUCKET" /yedekler/campinly/minio
```

Cron örneği (her gün 03:45):

```cron
45 3 * * * mc mirror --overwrite campinly/campinly /yedekler/campinly/minio
```

Yedek dizinini ayrıca farklı bir makineye/depolamaya kopyala (yalnızca aynı diskte tutulan yedek yedek sayılmaz). Yedeklerin açılabildiğini periyodik olarak dene.

### Geri yükleme

1. Uygulamayı durdur (`docker compose --profile app stop app`).
2. Boş bir veritabanına geri yükle (PostGIS uzantısı imajda hazırdır; migration'lar dump'ın içindedir):
   ```bash
   docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' \
     < /yedekler/campinly/db-YYYY-AA-GG.dump
   ```
3. Görselleri geri koy: `mc mirror --overwrite /yedekler/campinly/minio campinly/"$S3_BUCKET"`; bucket'ta anonim okuma politikasının açık olduğunu doğrula (`minio-init` servisi bunu kurar).
4. `npm run db:deploy` ile bekleyen migration varsa uygula, uygulamayı başlat ve bir kamp detayı ile bir fotoğrafın açıldığını kontrol et.

## Google kutusu

Kamp detayında, kullanıcı **tıklayınca** Google Places (New) üzerinden puan + en çok 5 yorum gösterilir. Varsayılan kapalıdır.

- Açmak için: `GOOGLE_PLACES_ENABLED=true`, `GOOGLE_PLACES_API_KEY` (yalnızca sunucuda; IP kısıtlı, yalnızca Places API (New) yetkili), `GOOGLE_PLACES_DAILY_LIMIT` (varsayılan 500; Details + Text Search toplamı). `GOOGLE_PLACES_ADMIN_RESERVE` (isteğe bağlı; boşsa limitin %10'u): limitin yönetim/betik için ayrılan kısmı; kullanıcı Details çağrıları yalnızca (limit − yedek) kadarını kullanabilir. Kullanıcı ucu IP başına saatte 10 istekle sınırlıdır.
- Akış: `GET /api/google-places/[campsiteId]` → bayrak kapalı/yayında olmayan kamp 404 → `googlePlaceId` yoksa 204 → IP başına saatte 30 → günlük limit (atomik sayaç, `GooglePlacesUsage`) → Place Details, sabit alan maskesi `id,rating,userRatingCount,reviews,googleMapsUri`. İstemci hata/limitte "Şu an gösterilemiyor" der.
- **Saklama:** Google içeriği (puan, yorum metni) veritabanına yazılmaz; yalnızca `googlePlaceId`, kontrol tarihi ve çağrı sayaçları tutulur. Sunucuda yalnızca 60 sn'lik işlem içi önbellek var (aynı kampa art arda tıklamada çağrı harcamamak için); tarayıcı/CDN önbelleği kapalı (`no-store`).
- Gösterim: yazar adı + Google profil bağlantısı, göreli zaman, metin değiştirilmeden (uzunsa "Devamını oku"), "Kaynak: Google Haritalar" ve "Google'da tüm yorumları gör". Campinly puanına dahil edilmez.
- Eşleştirme (yalnızca admin): `/admin/kamplar/[id]` → "Google eşleşmesi" → "Adayları getir" (Text Search, her arama limitten düşer) → seçilen adayın yer kimliği kaydedilir; denetim kaydına yazılır. Yer kimlikleri zamanla değişebilir: `npm run refresh:google-place-ids -- --apply` periyodik çalıştırılır (önce `--apply` olmadan kuru çalıştırma) (ör. haftalık cron).
- Üretime almadan önce Google Maps Platform şartlarını ve ilgili SKU fiyatlarını güncel haliyle kontrol et; yurt dışı aktarımı gizlilik metnine yansıt.

## Lisans ve ticari kullanım

Kod [PolyForm Noncommercial 1.0.0](LICENSE.md) ile paylaşılır. Kişisel, eğitim amaçlı ve ticari olmayan kullanım, değiştirme ve paylaşma serbesttir; `LICENSE.md` ve içindeki "Required Notice" satırı korunmalıdır.

**Ticari kullanım için önce yazılı izin gerekir.** İletişim: [github.com/ayberkkk](https://github.com/ayberkkk)

Commercial use requires prior written permission. Contact: [github.com/ayberkkk](https://github.com/ayberkkk)

Bu lisans yalnızca bu projenin kodunu ve özgün içeriğini kapsar. Üye içerikleri, "Campinly" adı ve logosu kapsam dışıdır. OpenStreetMap verisi ile üçüncü taraf paketler kendi lisanslarına tabidir.

## Atıflar ve lisanslar

- Kamp alanları ve idari sınırlar © [OpenStreetMap](https://www.openstreetmap.org/copyright) katkıcıları, [ODbL](https://opendatacommons.org/licenses/odbl/) lisanslıdır. Harita üzerinde ve "Veri kaynakları" sayfasında atıf görünür kalmalıdır.
- Harita karoları [OpenFreeMap](https://openfreemap.org) üzerinden, © [OpenMapTiles](https://www.openmaptiles.org) şemasıyla sunulur.
- Resmî kaynaklı fotoğraflarda kaynak ve lisans kamp detayında gösterilir.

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
- Parolalar argon2id; e-posta jetonları yalnızca sha256 özetiyle saklanır (sıfırlama 1 sa, tek kullanım); e-posta doğrulama 6 haneli kodla, 5 dk, AUTH_SECRET anahtarlı özet.
- Hata kodları: `lib/auth/error-codes.ts` (`/giris?error=` değerleri).

## Veri içe aktarma ve kamp alanı API'si (aşama b)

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
