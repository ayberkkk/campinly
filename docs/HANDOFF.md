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
- **Aşama (a)** — bitti, commit `ee52700`. **Aşama (b)** — bitti, commit `dd7d8d2` (WIP).
- **Redesign "Patika" — yapıldı, commit'lenmedi (2026-12-09).** Beyaz zemin, ladin yeşili, sarı patika vurgusu, imza öğe patika işareti (yeşil üstünde beyaz çubuk). Fontlar: Bricolage Grotesque + Hanken Grotesk. **Yalnızca açık tema** (kullanıcı kararı; koyu palet kodda yedekte). Ayrıntı: `DESIGN.md` (baştan yazıldı). `impeccable` skill'i o bilgisayarda yoktu; `frontend-design` kullanıldı.
- Ana sayfa zenginleştirildi: hero güven notları, "Nasıl bir yer arıyorsun?", "Yola çıkmadan önce", SSS (+FAQPage JSON-LD). Metinler `content/landing.ts`.
- Giriş/kayıt: split kart, header/footer gizli, animasyonlu açılış.
- Küçük işler bitti: `fetchAllMatching` silindi (filtreli `/api/map/points` tek istek, `fetchFilteredPoints`), `lib/ui/safe-url.ts` silindi (`lib/url.ts`), pin kartı `cover` zaten kullanılıyordu.
- Doğrulama: typecheck, lint, 176 test, `next build` ve prod duman testi (9 rota) temiz. Kontrast ölçüldü.
- Yeni bilgisayar notu: `package-lock.json` eşzamansız (`npm ci` hata verir) → `npm install --no-package-lock`; PostGIS imajı arm64 değil → `DOCKER_DEFAULT_PLATFORM=linux/amd64 docker compose up -d`; `npx next typegen` (PageProps tipleri) gerekir.

## Sıradaki adımlar
1. Kullanıcıdan onay al, sonra commit.
2. Gerçek cihazda 390px bak (ana sayfa, giriş/kayıt, harita bottom sheet, detay); kamp detay sayfasını görsel kontrol et.
3. İstenirse pinleri de patika işaretine çevir (`lib/map/map-images.ts`), `/hesap/onay` sayfasını yeni karta taşı.
4. **Aşama (c) — dilim 1 (yorum + puan) commit `b62dc22`; dilim 2 (fotoğraf yükleme) yazıldı, commit'lenmedi.** Fotoğraf: `/kamp/[slug]/fotograf`, `POST /api/campsites/[slug]/photos` (Origin denetimi, rate limit, 15 MB), `lib/services/photos.ts`. Yeni üye (`approvedPostCount < NEW_USER_LINK_THRESHOLD`) fotoğrafı `PENDING`: **onay arayüzü yok, aşama (f) admin kuyruğunu bekliyor** (o zamana dek DB'den onaylanır). Kalanlar: "Burada kamp yaptım", favoriler, yorum yanıtı / faydalı oyu, şikâyet (aşama d/e), yorum formunun mobil kontrolü.

## Kullanıcı kararları (tekrar sorma)
- **Fotoğraf:** üye fotoğrafları + kamp alanının kendi (resmî/admin) kapak fotoğrafı. Wikimedia Commons yok, scraping yok.
- **Rotalar:** campinly.com (`/`) = tanıtım sayfası; harita `/harita`.
- **Admin paneli (aşama f):** kullanıcının **cross-brow** projesindeki admin/CMS'ten uyarlanacak (`public/admin.html|css|js`, `admin-charts.js`; tanıtım metinleri/SSS CMS'ten düzenlenir; müşteri yönetimi: doğrula/askıya al/sil). cross-brow düz HTML/JS + Node — dosyaları kopyalama, yapıyı ve örüntüleri React/shadcn'e taşı. Tanıtım sayfası metinleri bu yüzden tek modülde: `content/landing.ts`.
- **Açık sorulara varsayılanlar:** public Overpass; nearSea/forested toplu otomatik tespit + admin düzeltmesi; il/ilçe sınırları OSM'den; SMTP_URL; `NEXT_PUBLIC_SITE_URL`; yorumlara her üye yanıt yazabilir; `tentsAllowed` etiket yoksa `null`.
- **Tasarım:** beyaz ağırlıklı, yeşil uyumlu, yalnızca açık tema; koyu + baştan yeşil reddedildi.
- **Çalışma şekli:** bc (backend) / fr (frontend) / cd (review) ajanları, dosya sahipliği sözleşmelerde. Kullanıcı istemeden commit/push yok.

## Bilinen açıklar
- Yasal sayfalardaki `[KÖŞELİ]` alanlar kullanıcı tarafından doldurulmalı + hukuki inceleme (yurt dışı aktarım rızasının zorunlu tutulması dahil).
- Google girişi `GOOGLE_CLIENT_ID` olmadan denenmedi.
- Mobil bottom sheet gerçek cihazda test edilmedi.
- 500 mükerrer kamp adayı (çoğu isimsiz OSM çiftleri) admin birleştirmesini bekliyor (aşama f).
