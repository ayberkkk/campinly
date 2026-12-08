# Devir notu — kaldığımız yer (2026-12-09)

Bu dosya başka bir bilgisayarda / yeni bir Claude oturumunda devam edebilmek için yazıldı.
Önce şunları oku: `PRODUCT.md`, `docs/PLAN.md`, `docs/STAGE-A-CONTRACT.md`, `docs/STAGE-B-CONTRACT.md`, `AGENTS.md`, `README.md`.

## Yeni bilgisayarda kurulum
1. `git clone https://github.com/ayberkkk/campinly.git && cd campinly`
2. `npm ci`
3. `.env.example` → `.env` kopyala (geliştirme değerleri yeterli; `AUTH_SECRET` için `openssl rand -base64 32`).
4. `docker compose up -d` (PostGIS 5455, MinIO 9010/9011, Mailpit 1035/8035)
5. `npm run db:generate && npm run db:migrate && npm run db:seed`
6. Veri (sıra önemli, toplam ~10 dk, Overpass bazen 502 verir — script tekrar dener):
   `npm run import:boundaries -- --save` → `npm run import:osm -- --save` → `npm run import:official`
   (`data/cache/` gitignore'da; ilk çalıştırmada Overpass'tan indirilir.)
7. `npm run dev` → http://localhost:3100 · Mailpit http://localhost:8035
   Test hesapları: `admin@ / moderator@ / ayse@ / mehmet@ / zeynep@campinly.local`, şifre `Campinly-Dev-2026!` (yalnızca yerel).

## Durum
- **Aşama (a)** — bitti, commit `ee52700`.
- **Aşama (b)** — işlev olarak bitti (bu commit, WIP): 2.403 OSM kampı, il/ilçe sınırları, harita `/harita`, liste `/kamp-alanlari`, detay `/kamp/[slug]` (proxy'de gerçek 404/308), filtreli `/api/map/points` ve `/api/campsites`, foto altyapısı (`lib/images.ts`, `Photo.source`, `Campsite.coverPhotoId`, resmî foto içe aktarma), CSP, tanıtım sayfası iskeleti (`content/landing.ts`, `components/landing/`). typecheck/lint/176 test temiz. **`next build` ve cd son incelemesi redesign sonrasına bırakıldı.**
- **Görsel tasarım REDDEDİLDİ** — kullanıcı: koyu + baştan sona yeşil "saha rehberi" görünümü "çok yapay zeka". İstek: **beyaz ağırlıklı, beyaz ve yeşil uyumlu, gerçekten farklı bir tasarım dili**, kurulu UI/UX skill'leri kullanılarak.

## Sıradaki adımlar
1. **Redesign (impeccable akışı):** `impeccable` skill'i Skill aracıyla doğrudan çalıştır (alt ajanlar skill çağıramıyor). `PRODUCT.md` (init) hazır ve onaylı — tekrar sorma. Devam: `reference/new-work.md` + `reference/new-work-world.md` → kullanıcıyla yeni görsel dünyayı seç → `DESIGN.md`'yi baştan yaz (eski DESIGN.md yalnızca "neyden kaçınılacak" kanıtı) → her UI düzenlemesinden önce `reference/craft-floor.md`. Görüntü üretimi yok → code-first.
2. Yeni dile göre yeniden boya: `app/globals.css` token'ları, fontlar, logo (yeniden tasarlanabilir), `lib/map/colors.ts` + `lib/map/map-style.ts` (harita renkleri), `lib/map/map-images.ts` (pin/küme çizimleri), kartlar, detay, tanıtım sayfası (`/`). Tanıtım sayfası **Persuade** modunda; harita/liste/detay **Operate**.
3. Redesign sonrası bekleyen küçük işler:
   - `components/map/campsite-api.ts` içindeki `fetchAllMatching`'i sil, filtreli `/api/map/points`'i tek istekle kullan (bc hazırladı).
   - `lib/ui/safe-url.ts` yerine `lib/url.ts` (`safeHttpUrl`) kullan.
   - Harita noktalarındaki `cover` (320px) alanını pin kartında kullan (`props.cover ?? null`).
   - `DESIGN.md` §5 ve §9 eskimiş — redesign'da zaten baştan yazılacak.
4. Doğrulama: typecheck, lint, test, `npm run build`, prod duman testi (`SKIP_ENV_VALIDATION=1 npx next start -p 3100` — yerelde dev `.env` ile prod kontrolü bilerek reddeder), tarayıcıda 390/1280 açık/koyu bakış, cd incelemesi → kullanıcıya sorup commit.
5. Sonra aşama (c): yorum + puan + fotoğraf yükleme (yükleme hattı `lib/images.ts` hazır; yorumda `revalidateTag(campsiteTag(slug), "max")`).

## Kullanıcı kararları (tekrar sorma)
- **Fotoğraf:** üye fotoğrafları + kamp alanının kendi (resmî/admin) kapak fotoğrafı. Wikimedia Commons yok, scraping yok.
- **Rotalar:** campinly.com (`/`) = tanıtım sayfası; harita `/harita`.
- **Admin paneli (aşama f):** kullanıcının **cross-brow** projesindeki admin/CMS'ten uyarlanacak (`public/admin.html|css|js`, `admin-charts.js`; tanıtım metinleri/SSS CMS'ten düzenlenir; müşteri yönetimi: doğrula/askıya al/sil). cross-brow düz HTML/JS + Node — dosyaları kopyalama, yapıyı ve örüntüleri React/shadcn'e taşı. Tanıtım sayfası metinleri bu yüzden tek modülde: `content/landing.ts`.
- **Açık sorulara varsayılanlar:** public Overpass; nearSea/forested toplu otomatik tespit + admin düzeltmesi; il/ilçe sınırları OSM'den; SMTP_URL; `NEXT_PUBLIC_SITE_URL`; yorumlara her üye yanıt yazabilir; `tentsAllowed` etiket yoksa `null`.
- **Çalışma şekli:** bc (backend) / fr (frontend) / cd (review) ajanları, dosya sahipliği sözleşmelerde. Kullanıcı istemeden commit/push yok.

## Bilinen açıklar
- Yasal sayfalardaki `[KÖŞELİ]` alanlar kullanıcı tarafından doldurulmalı + hukuki inceleme (yurt dışı aktarım rızasının zorunlu tutulması dahil).
- Google girişi `GOOGLE_CLIENT_ID` olmadan denenmedi.
- Mobil bottom sheet gerçek cihazda test edilmedi.
- 500 mükerrer kamp adayı (çoğu isimsiz OSM çiftleri) admin birleştirmesini bekliyor (aşama f).
