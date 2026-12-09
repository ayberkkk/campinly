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

## Aşama (d) — Forum (yapıldı, 2026-12-09)
Sözleşme: `docs/STAGE-D-CONTRACT.md` (+ "bc notları"). `/forum`, `/forum/[kategori]`, `/forum/[kategori]/[konu]`, `/forum/yeni?kategori=&kamp=`. Markdown (`react-markdown` + `remark-gfm`, ham HTML/görsel kapalı, güvenli bağlantılar), alıntı, beğeni, takip, düzenle/sil (yumuşak), moderatör sabitle/kilitle (AuditLog), şikâyet (FORUM_TOPIC/FORUM_POST), bildirim kayıtları (TOPIC_REPLY, QUOTE; commit sonrası, yalnızca aktif üyeler). Proxy'de forum 404 kapısı (`lib/forum-gate.ts`). Yeni üye bağlantı kuralı artık markdown AST ile (`lib/validation/links.ts`, yorumlar dahil). Hız sınırları: forum:topic/post/like/mod. Kalan: düzenle/sil/moderatör akışları tarayıcıda denenmedi; bildirim arayüzü aşama (e).

## Aşama (e) dilim 1 — bildirimler, profil, rozetler (yapıldı, 2026-12-09)
Sözleşme: `docs/STAGE-E-CONTRACT.md` (+ bc notları). `/bildirimler` (proxy korumalı), başlıkta zil + okunmamış sayısı, e-posta (ACTIVE + doğrulanmış + tercih; aynı konu/yorum için okunmamış e-postalı bildirim varsa kısılır; `after()` ile commit sonrası). `/u/[username]` herkese açık profil (proxy kapısı: bilinmeyen/aktif olmayan 404, büyük harf 308; e-posta/rol/tercih asla dönmez), "Gittiği kamplar" nokta haritası, rozetler (7 kod, migration `20261209130000_badge_definitions`, `evaluateBadges` olay sonrası; mevcut üyeler için `npm run db:badges`). `/hesap` Genel: profil düzenleme (ayrılmış adlar reddedilir), bildirim tercihleri (`#bildirim-tercihleri`), rozet listesi. Yazar adları profile bağlı. Kalan (dilim 2): KVKK veri indirme + hesap silme, şifre değiştirme, avatar yükleme. Tarayıcıda denenmedi: başka üyenin yanıtıyla zil sayısı + Mailpit e-postası, form kaydetme.

## Arayüz yükseltmesi (başladı, 2026-12-09)
Kullanıcı kararı: "Patika" korunur ve yükseltilir (yeni dünya değil); kapsam ana sayfa, harita, liste+detay, forum+hesap. impeccable critique (dual-agent) sonucu 25/40; 23 bulgu. Kullanıcı seçimi: önce **içerik dürüstlüğü**, kapsam **P1 + P2**:
- P1: F1 bozuk OSM isimleri başlıkta ("1 tent", Kiril) → `lib/ui/display-name.ts` isim kalitesi kontrolü + listede adsızları arkaya; F2 ana sayfa "çok yakında" metinleri (forum/favori/foto canlı) + üyeye oturuma göre CTA (`content/landing.ts`, `components/landing/sections.tsx`); F3 detayda "Yol tarifi" başlığa + mobil sabit eylem çubuğu.
- P2: F4 boş foto kutusu → ince davet satırı, galeri yalnızca foto varsa; F5 `buttonVariants({className})` twMerge yok → son CTA yeşil kalıyor; F6 harita açıklaması renk=ücret / simge=tür ayrımı; F7 olanaklar simge+etiket; F8 mobilde harita açıklaması yok; F9 takip düğmesi durumu; F10 pin seçiminde z13 dalışı; F11 harita sayfasında başlık ızgarası; F20 il kartlarında turistik şehir fotoğrafları → doğa görseli ya da il nokta haritası.
- Dedektör: `/kamp-alanlari` h1→h3 atlama, telefonda iç içe kart, `.land-pin` sekme eğrisi.
**Uygulandı (P1+P2, 2026-12-09):** F1 isim kalitesi (`isLowQualityName`, SQL eşi `JUNK_NAME_SQL_RE`; 83 alan yeni adsız; bilinen yanlış pozitif "Garden Camping … 500 лир"), F2 metin + oturuma duyarlı topluluk CTA'sı, F3 başlıkta Yol tarifi + mobil eylem çubuğu (`action-bar.tsx`), F4 ince foto daveti + galeri/lightbox, F5 `buttonVariants` cn ile birleşiyor, F6/F8 açıklama + mobil "İşaretler", F7 etiketli olanaklar, F9 takip düğmesi, F10 seçim yakınlaşması ≤11 + "Görünüme dön", F11 tam genişlik başlık, F13 "Hesabım", F18, F20 il nokta haritaları (yeni foto izin listesi), dedektör maddeleri. Kullanıcı görselleri bağlandı (bölümler, kapanış CTA, çizimler, OG). Kalan riskler: mobil 390 gerçek cihazda bakılmadı; eylem çubuğundaki favori ile başlıktaki favori ayrı durum tutuyor; "Görünüme dön" elle kaydırınca temizlenmiyor; `public/logo/aday-*.png` logo adayları kullanıcı kararını bekliyor. P3 turu da yapıldı: F12 çekmecede "Türkiye'de N · bu görünümde M", F14 hizalı kapsayıcılar (6xl dış, 3xl sola yaslı okuma sütunu), F15 numaralı sayfalama, F16 puan eşiği sayıları (`/api/campsites?puansayilari=1`), F17 konum varken Mesafe sıralaması, F19, F21 hero etiket çakışma çözümü + mobil başlık satırı, F22 forum göreli tarih (`relative-time.tsx`, sunucuda mutlak), F23 hesap katkı kutucukları + yorum hatırlatması, favori durum paylaşımı, "Görünüme dön" elle harekette temizleniyor, isim kuralı çoğunluk Latin dışıysa.
ImageFX prompt'ları: `docs/IMAGEFX-PROMPTS.md` (kullanıcı üretip `public/foto`, `public/foto/il`, `public/cizim`, `public/og.jpg` yollarına koyacak). Filtre çip satırı kesilmesi düzeltildi (masaüstünde sarıyor, mobilde kenar soluklaşması).

## Sıradaki adımlar
1. Kullanıcıdan onay al, sonra commit.
2. Gerçek cihazda 390px bak (ana sayfa, giriş/kayıt, harita bottom sheet, detay); kamp detay sayfasını görsel kontrol et.
3. İstenirse pinleri de patika işaretine çevir (`lib/map/map-images.ts`), `/hesap/onay` sayfasını yeni karta taşı.
4. **Aşama (c) — dilim 1 (yorum + puan) commit `b62dc22`; dilim 2 (fotoğraf yükleme) commit `bcdc408`; dilim 3 ("Burada kamp yaptım" + favori) commit'li** (`lib/services/camp-status.ts`, `lib/actions/camp-status.ts`, detay sayfası başlığında Suspense'li `CampStatus`; favori listesi sayfası henüz yok). Fotoğraf: `/kamp/[slug]/fotograf`, `POST /api/campsites/[slug]/photos` (Origin denetimi, rate limit, 15 MB), `lib/services/photos.ts`. Yeni üye (`approvedPostCount < NEW_USER_LINK_THRESHOLD`) fotoğrafı `PENDING`: **onay arayüzü yok, aşama (f) admin kuyruğunu bekliyor** (o zamana dek DB'den onaylanır). Kalanlar (sırayla):
   - ~~Favorilerim ve "kamp yaptıklarım" sayfası~~ — yapıldı: `/hesap/favoriler`, `/hesap/kamp-yaptiklarim` (`listUserCampsites` in `lib/services/campsites.ts`, `components/account/user-camp-list.tsx`, hesap sekmeleri + kullanıcı menüsü bağlantıları). "Burada kamp yaptım" düğmesi tarayıcıda denendi, çalışıyor.
   - ~~Yorum yanıtı, faydalı oyu, şikâyet~~ — yapıldı (dilim 5): `lib/services/review-social.ts`, `lib/actions/review-social.ts`, `lib/validation/social.ts`, `components/campsite/review-social{,-buttons}.tsx`. Yanıtlar önbellekli kamp verisinde (`recentReviews[].replies`, en çok 20); "oy verdim mi / benim mi" kişiye özel, Suspense içinde tek sorguyla. Yanıt silme yumuşak (`status: DELETED`), sahibi ya da moderatör. Yorum sahibine `Notification(REVIEW_REPLY)` düşer (**bildirim arayüzü yok**). Şikâyet: yorum ve yanıt için (`Report`, aynı hedefe açık şikâyet tekrarlanmaz); **moderasyon kuyruğu aşama (f)'de**. Yazan kişinin değişikliği hemen görmesi için yorum/yanıt eylemleri `updateTag` kullanıyor (`revalidateTag(…,"max")` sayfayı yeniden çizmiyordu).
   - Bildirimler sayfası (`Notification` kayıtları birikiyor, okunmuyor).
   - Mobil (390px) kontrolü: ana sayfa (yeni fotoğraf şeridi, il kartları), giriş/kayıt, yorum formu, fotoğraf yükleme, harita alt paneli, detay sayfası. Pencere küçültme araca yansımadı, hâlâ doğrulanmadı.
   - Detay sayfası görsel kontrolü: koordinat plakası hâlâ eski "nirengi plakası" biçiminde; çaprazlama ikonunda ölü `dark:` sınıfı var.
   - Aşama (f): admin paneli (fotoğraf onay kuyruğu dahil), kullanıcının cross-brow projesinden uyarlanacak.
   - Küçükler: pinleri waymark şekline çevirmek, `/hesap/onay` yeni kart düzenine, build günlüğündeki `NEXT_PRERENDER_INTERRUPTED` satırları, `official-sites.json` boş.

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

## Stok fotoğraflar (Pexels)

`public/foto/` altında 4 Pexels fotoğrafı (kiyi=12921226, sis=8985295, karavan=13601011, vadi=33102155). Pexels lisansı atıf zorunlu tutmaz. Yalnızca ana sayfada **dekor** olarak kullanılır (Explore şeridi, kapanış bölümü); hiçbir kampın fotoğrafı gibi sunulmaz. Kamp fotoğrafları yalnızca üye yüklemesinden gelir. Kot çizgileri (ContourLines) sadece ana sayfa hero, giriş/kayıt ve 404'te kalır; detay başlığı, il kartları, boş durum ve CampArt'tan çıkarıldı.

İl kartları: `public/foto/il/<slug>.jpg` (Pexels; antalya=22921961, mugla=8011460, izmir=40164352, istanbul=41335265, isparta=8669165, canakkale=8000391, rize=10348767). Listede olmayan il kartı düz yeşil gradyan görünür; yeni il eklemek için dosyayı koy ve `PROVINCE_PHOTOS` kümesine slug'ı ekle (`components/landing/sections.tsx`). Fotoğraflar ilin genel manzarası, kamp alanı değil.

## Aşama (f) için notlar (aşama e'den)
- Fotoğraf onayı (admin kuyruğu): onaylayınca `evaluateBadges(uploaderId)` + `updateTag(userTag(uploaderId))` çağır (PHOTOGRAPHER rozeti, profil sayacı).
- Üye askıya alma / silme / geri alma: `updateTag(userTag(id))`, `forgetProfileGate(username)` (`lib/profile-gate.ts`) ve `updateTag("user:name:<username>")` çağır; yoksa profil 404/200 durumu önbellek süresi kadar gecikir.
- Görünen ad değişimi: forum/yorum önbelleklerindeki yazar adları hemen güncellenmez (kabul edilen bayatlık, dakikalar); yalnızca profil (`user:<id>`) anında tazelenir.
