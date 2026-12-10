# Devir notu — kaldığımız yer (2026-12-09)

Bu dosya başka bir bilgisayarda / yeni bir Claude oturumunda devam edebilmek için yazıldı.
**Yeni oturum için okuma sırası:** bu dosyanın "Durum" ve "Sıradaki adımlar" bölümleri → `PRODUCT.md` → `DESIGN.md` → `docs/PLAN.md` (§8 aşama planı) → üzerinde çalışacağın aşamanın sözleşmesi (`docs/STAGE-*-CONTRACT.md`; son yazılan: `STAGE-E-CONTRACT.md`) → `AGENTS.md` (Next.js 16 farklı: `node_modules/next/dist/docs/`). Kullanıcıya tekrar sorulmayacak kararlar aşağıda "Kullanıcı kararları" bölümünde.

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

## Durum (2026-12-09 sonu)
Plan aşamaları: a altyapı · b OSM/harita · c yorum/foto/kamp yaptım · d forum · **e profil/bildirim/rozet/KVKK** · f admin/moderasyon · g Google kutusu · h SEO/README.
- **Bitti ve push'landı:** a, b, c (dilim 1-5), d, arayüz yükseltmesi (impeccable critique P1-P3), kullanıcının görselleri + yeni logo (`ec0fbb7`, kullanıcının kendi commit'i), e dilim 1, e dilim 2, ana sayfa yeniden tasarımı. **f dilim 1 ve 2 yapıldı (2026-12-10).** Ayrıntılar aşağıdaki bölümlerde.
- Son doğrulama: typecheck, lint, 450 test temiz. `next build` en son aşama (d) sonunda çalıştırıldı — sonraki oturumda bir kez çalıştır (dev sunucusunu durdurup).
- Yeni bilgisayar notu: `package-lock.json` eşzamansız olabilir (`npm ci` hata verirse `npm install`); PostGIS imajı arm64 değil → `DOCKER_DEFAULT_PLATFORM=linux/amd64 docker compose up -d`; `npx next typegen` gerekir; migration'lar `npm run db:deploy`, örnek üyelerin rozetleri `npm run db:badges`.

## Aşama (d) — Forum (yapıldı, 2026-12-09)
Sözleşme: `docs/STAGE-D-CONTRACT.md` (+ "bc notları"). `/forum`, `/forum/[kategori]`, `/forum/[kategori]/[konu]`, `/forum/yeni?kategori=&kamp=`. Markdown (`react-markdown` + `remark-gfm`, ham HTML/görsel kapalı, güvenli bağlantılar), alıntı, beğeni, takip, düzenle/sil (yumuşak), moderatör sabitle/kilitle (AuditLog), şikâyet (FORUM_TOPIC/FORUM_POST), bildirim kayıtları (TOPIC_REPLY, QUOTE; commit sonrası, yalnızca aktif üyeler). Proxy'de forum 404 kapısı (`lib/forum-gate.ts`). Yeni üye bağlantı kuralı artık markdown AST ile (`lib/validation/links.ts`, yorumlar dahil). Hız sınırları: forum:topic/post/like/mod. Kalan: düzenle/sil/moderatör akışları tarayıcıda denenmedi; bildirim arayüzü aşama (e).

## Aşama (e) dilim 1 — bildirimler, profil, rozetler (yapıldı, 2026-12-09)
Sözleşme: `docs/STAGE-E-CONTRACT.md` (+ bc notları). `/bildirimler` (proxy korumalı), başlıkta zil + okunmamış sayısı, e-posta (ACTIVE + doğrulanmış + tercih; aynı konu/yorum için okunmamış e-postalı bildirim varsa kısılır; `after()` ile commit sonrası). `/u/[username]` herkese açık profil (proxy kapısı: bilinmeyen/aktif olmayan 404, büyük harf 308; e-posta/rol/tercih asla dönmez), "Gittiği kamplar" nokta haritası, rozetler (7 kod, migration `20261209130000_badge_definitions`, `evaluateBadges` olay sonrası; mevcut üyeler için `npm run db:badges`). `/hesap` Genel: profil düzenleme (ayrılmış adlar reddedilir), bildirim tercihleri (`#bildirim-tercihleri`), rozet listesi. Yazar adları profile bağlı. Kalan (dilim 2): KVKK veri indirme + hesap silme, şifre değiştirme, avatar yükleme. Tarayıcıda denenmedi: başka üyenin yanıtıyla zil sayısı + Mailpit e-postası, form kaydetme.

## Aşama (e) dilim 2 — hesap güvenliği ve KVKK (yapıldı, 2026-12-09)
`/hesap/guvenlik` şifre değiştir (diğer oturumlar `sessionsValidAfter` ile birkaç dakika içinde düşer; Google-only üyeye e-postayla şifre belirleme bağlantısı), `/hesap/gizlilik` verilerimi indir (`/hesap/gizlilik/indir`, JSON, sızıntı testli) + hesap silme (anonimleştir/sil, tek transaction, sayaçlar/ortalamalar yeniden hesaplanır, Google-only üyede son 10 dk giriş şartı, son yönetici korunur), avatar (`POST /api/account/avatar`, sharp 256 WebP, EXIF yok), `avatarUrl()` sırası avatarKey → Google → baş harf, yazma eylemleri `getLiveAccountUser` ile DB durumunu yeniden denetler. cd incelemesi H1/H2/M1-M5/L1-L5 uygulandı. Tarayıcıda yalnızca sayfa görünümü denendi; silme/şifre/avatar testlerle doğrulandı.

## Ana sayfa yeniden tasarımı (yapıldı, 2026-12-09)
Kullanıcı isteği: daha güçlü, slider'lı. Tam ekran foto slider hero (crossfade + Ken Burns, duraklatma, okunabilir örtü, "Örnek görsel" etiketleri), nokta haritası ayrı bölümde (görünce sahnelenir), 18 illik il carousel'i, öne çıkan kamplar carousel'i, forumdan son konular, kaydırınca belirme. Kütüphane yok (scroll-snap + küçük istemci bileşenleri). DESIGN.md §4 ve §9 güncellendi. Mobilde hero altı tarayıcıda görülmedi.

## Aşama (f) dilim 1 — yönetim paneli ve moderasyon (yapıldı, 2026-12-10)
Sözleşme: `docs/STAGE-F-CONTRACT.md` (kararlar + "bc imzaları" + bilinen sınırlar). `/admin` (moderatör+; değilse proxy 404): pano (kuyruk sayıları, 7/30 gün, admin'e 30 günlük grafikler + Google çağrı özeti), `/admin/sikayetler` (hedef bazında gruplu; gizle / yeniden yayınla / sil / reddet / çözüldü kapat / yazarı uyar / askıya al; sayaçlar, kapak, açılış iletisi+konu birlikte), `/admin/fotograflar` (PENDING onay/red, toplu; onayda rozet + profil etiketi; redde `PHOTO_REJECTED` bildirimi), `/admin/kullanicilar` (+detay: uyar, askıya al/kaldır, rol — yalnızca admin, son admin korumalı; hesap sil — yalnızca admin), `/admin/denetim` (yalnızca admin, proxy'de 404). Her eylem `AuditLog`'a, aynı transaction'da. E-posta yalnızca admin görür. Yapı cross-brow admin'den (açık tema). Kod: `lib/services/admin/*`, `lib/actions/admin.ts`, `app/admin/**`, `components/admin/**`. Örnek veri: `npm run db:seed:moderation` (yalnızca yerel; deneme üyeleri `deneme_*`). Tarayıcıda denendi (admin): gizle, reddet, foto onay, askıya al/kaldır (Mailpit e-postası geldi), toast. Denenmedi: rol değiştirme, admin hesap silme, uyarı, moderatör hesabıyla tarayıcı (curl ile denetim 404 + e-postasız liste doğrulandı), mobil çekmece. Bilinen sınır: gizli fotoğrafın depo nesnesi URL'den hâlâ erişilebilir.

## Aşama (f) dilim 2 — kamp verisi ve öneriler (yapıldı, 2026-12-10)
`/admin/kamplar` (arama/süzgeç: durum, kaynak, il, OSM'de kayıp, isimsiz; düzenleme — değişen alan otomatik `lockedFields`, "Kilidi aç", konum değişince il/ilçe, kapak seçimi, gizle/yayınla; slug sabit), `/admin/kamplar/birlestir` (yalnızca admin; kalan PUBLISHED olmalı; yorum/yanıt/foto/favori/kamp yaptım/forum etiketi taşınır, çakışan yorumda yenisi kalır, doldurulan alanlar kilitlenir, eski slug 308 yönlenir), `/admin/kamplar/mukerrer` (yalnızca admin; yarıçap/benzerlik süzgeci, "Farklı yerler" → `DuplicateDismissal`), `/admin/oneriler` (onay → kalıcı slug onayda atanır, `reviewedById`, `approvedPostCount`+1, bildirim; red gerekçeli), `/admin/osm` (yalnızca admin; çalıştırma geçmişi, içe aktarma yalnızca CLI). Üye tarafı `/kamp-oner` (harita seçici + enlem/boylam, 300 m yakındaki uyarısı `GET /api/campsites/yakindaki`, Türkiye dışı red, yeni üyeye bağlantı/web yok, 5/gün, en çok 10 bekleyen, "Önerilerim"). Favori/kamp yaptım/yorum yazımı kampı `FOR SHARE` kilitleyip PUBLISHED doğrular. Harita kurulumu ortak: `lib/map/maplibre-setup.ts`. Tarayıcıda denendi: mükerrer liste, birleştirme (yönlendirme 308), öneri onayı, öneri formu haritası + yakındaki uyarısı, ana harita. Denenmedi: öneri gönderimi (üye hesabıyla), kamp düzenleme kaydı/kilit açma, red akışı, mobil. Bilinen sınırlar: süreç içi önbellek (çoklu örnekte ≤60 sn bayat), gizli foto nesnesi açık.

## Arayüz yükseltmesi (başladı, 2026-12-09)
Kullanıcı kararı: "Patika" korunur ve yükseltilir (yeni dünya değil); kapsam ana sayfa, harita, liste+detay, forum+hesap. impeccable critique (dual-agent) sonucu 25/40; 23 bulgu. Kullanıcı seçimi: önce **içerik dürüstlüğü**, kapsam **P1 + P2**:
- P1: F1 bozuk OSM isimleri başlıkta ("1 tent", Kiril) → `lib/ui/display-name.ts` isim kalitesi kontrolü + listede adsızları arkaya; F2 ana sayfa "çok yakında" metinleri (forum/favori/foto canlı) + üyeye oturuma göre CTA (`content/landing.ts`, `components/landing/sections.tsx`); F3 detayda "Yol tarifi" başlığa + mobil sabit eylem çubuğu.
- P2: F4 boş foto kutusu → ince davet satırı, galeri yalnızca foto varsa; F5 `buttonVariants({className})` twMerge yok → son CTA yeşil kalıyor; F6 harita açıklaması renk=ücret / simge=tür ayrımı; F7 olanaklar simge+etiket; F8 mobilde harita açıklaması yok; F9 takip düğmesi durumu; F10 pin seçiminde z13 dalışı; F11 harita sayfasında başlık ızgarası; F20 il kartlarında turistik şehir fotoğrafları → doğa görseli ya da il nokta haritası.
- Dedektör: `/kamp-alanlari` h1→h3 atlama, telefonda iç içe kart, `.land-pin` sekme eğrisi.
**Uygulandı (P1+P2, 2026-12-09):** F1 isim kalitesi (`isLowQualityName`, SQL eşi `JUNK_NAME_SQL_RE`; 83 alan yeni adsız; bilinen yanlış pozitif "Garden Camping … 500 лир"), F2 metin + oturuma duyarlı topluluk CTA'sı, F3 başlıkta Yol tarifi + mobil eylem çubuğu (`action-bar.tsx`), F4 ince foto daveti + galeri/lightbox, F5 `buttonVariants` cn ile birleşiyor, F6/F8 açıklama + mobil "İşaretler", F7 etiketli olanaklar, F9 takip düğmesi, F10 seçim yakınlaşması ≤11 + "Görünüme dön", F11 tam genişlik başlık, F13 "Hesabım", F18, F20 il nokta haritaları (yeni foto izin listesi), dedektör maddeleri. Kullanıcı görselleri bağlandı (bölümler, kapanış CTA, çizimler, OG). Kalan riskler: mobil 390 gerçek cihazda bakılmadı; eylem çubuğundaki favori ile başlıktaki favori ayrı durum tutuyor; "Görünüme dön" elle kaydırınca temizlenmiyor; `public/logo/aday-*.png` logo adayları kullanıcı kararını bekliyor. P3 turu da yapıldı: F12 çekmecede "Türkiye'de N · bu görünümde M", F14 hizalı kapsayıcılar (6xl dış, 3xl sola yaslı okuma sütunu), F15 numaralı sayfalama, F16 puan eşiği sayıları (`/api/campsites?puansayilari=1`), F17 konum varken Mesafe sıralaması, F19, F21 hero etiket çakışma çözümü + mobil başlık satırı, F22 forum göreli tarih (`relative-time.tsx`, sunucuda mutlak), F23 hesap katkı kutucukları + yorum hatırlatması, favori durum paylaşımı, "Görünüme dön" elle harekette temizleniyor, isim kuralı çoğunluk Latin dışıysa.
ImageFX prompt'ları: `docs/IMAGEFX-PROMPTS.md` (kullanıcı üretip `public/foto`, `public/foto/il`, `public/cizim`, `public/og.jpg` yollarına koyacak). Filtre çip satırı kesilmesi düzeltildi (masaüstünde sarıyor, mobilde kenar soluklaşması).

## Sıradaki adımlar (bir sonraki oturum buradan başlar)
1. **Aşama (f) dilim 3** (dilim 1 ve 2 bitti): tanıtım metinleri/SSS CMS'i (`content/landing.ts` → DB). Eski not: Kaynak: kullanıcının **cross-brow** projesindeki admin/CMS (aşağıda "Kullanıcı kararları"); `docs/PLAN.md` §6 ekran 13-20 ve §4 yetki. Yeni sözleşme `docs/STAGE-F-CONTRACT.md` yazılacak (önceki sözleşmeleri örnek al). İçerik:
   - Pano (7/30 gün sayılar), moderasyon kuyruğu (şikâyetler: REVIEW, REVIEW_REPLY, FORUM_TOPIC, FORUM_POST; gizle/sil/uyar/askıya al), **PENDING fotoğraf onay kuyruğu**, kamp önerileri, kamp alanları (düzenle/kilitli alanlar/birleştir; ~500 mükerrer aday), kullanıcılar (rol, askı, geçmiş), audit log, tanıtım metinleri/SSS'nin CMS'ten düzenlenmesi (`content/landing.ts`).
   - Mutlaka: aşağıdaki "Aşama (f) için notlar" (rozet + profil önbelleği temizleme).
2. **Gerçek telefonda 390px kontrolü** (hiç yapılmadı; tarayıcı aracı pencereyi daraltamıyor): yeni ana sayfa (hero altı, carousel'ler), harita alt paneli + "İşaretler", kamp detay mobil eylem çubuğu, hesap sekmeleri, giriş/kayıt.
3. **Tarayıcıda elle denenmemiş akışlar:** başka üyenin yanıtıyla zil sayısı + Mailpit e-postası; profil/tercih formu kaydetme; avatar yükleme; şifre değiştirme; hesap silme (yalnızca deneme hesabıyla); ana sayfa slider'ın fare/klavye ile durması, carousel sürükleme; kamp detayında iki favori düğmesinin eşlenmesi.
4. Aşama (g) Google kutusu (kapalı başlar, `docs/PLAN.md` §5), aşama (h) SEO (il/ilçe sayfaları, sitemap, JSON-LD) + README.
5. Küçükler: `next build` + prod duman testi; build günlüğündeki `NEXT_PRERENDER_INTERRUPTED` satırları; `official-sites.json` boş; `/hesap/onay` eski kart düzeninde; pinleri patika işaretine çevirmek (istenirse); kullanılmayan eski stok fotoğraflar (`public/foto/kiyi|sis|vadi.jpg`, `public/foto/il/{antalya,mugla,izmir,istanbul,isparta,canakkale,rize}.jpg`) silinebilir; `mardin.jpg` savan gibi görünüyor (kullanıcı yeniden üretebilir); satır sonları karışık (CRLF/LF) — `.gitattributes` eklemek düşünülebilir.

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

## Görseller
- Ana sayfa ve bölüm görselleri kullanıcının ImageFX ile ürettiği **dekor** görsellerdir (`docs/IMAGEFX-PROMPTS.md`): `public/foto/{hero,karavan,aile,gece,baslangic}.jpg`, il görselleri `public/foto/il/<slug>.jpg` (izin listesi `components/landing/province-photos.ts`; listede olmayan il nokta haritası gösterir), çizimler `public/cizim/*.png`, paylaşım görseli `app/opengraph-image.jpg`. Hiçbiri bir kamp alanının fotoğrafı gibi sunulmaz ("Örnek görsel" etiketi). Kamp fotoğrafları yalnızca üye yüklemesi / resmî kaynaktan gelir.
- Logo: kullanıcı kendisi değiştirdi (`ec0fbb7`, `public/logo/`).

## Aşama (f) için notlar (aşama e'den)
- Fotoğraf onayı (admin kuyruğu): onaylayınca `evaluateBadges(uploaderId)` + `updateTag(userTag(uploaderId))` çağır (PHOTOGRAPHER rozeti, profil sayacı).
- Üye askıya alma / silme / geri alma: `updateTag(userTag(id))`, `forgetProfileGate(username)` (`lib/profile-gate.ts`) ve `updateTag("user:name:<username>")` çağır; yoksa profil 404/200 durumu önbellek süresi kadar gecikir.
- Görünen ad değişimi: forum/yorum önbelleklerindeki yazar adları hemen güncellenmez (kabul edilen bayatlık, dakikalar); yalnızca profil (`user:<id>`) anında tazelenir.
