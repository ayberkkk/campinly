# Campinly — Uygulama Planı (taslak, onay bekliyor)

## 0. Özet kararlar

| Konu | Karar |
|---|---|
| Framework | Next.js (App Router, en güncel kararlı sürüm) + TypeScript (strict) |
| Paket yöneticisi | npm (prompt `npm run ...` diyor) |
| DB | PostgreSQL 16 + PostGIS 3 + `pg_trgm` (isim benzerliği / mükerrer tespiti) |
| ORM | Prisma. Coğrafi kolonlar `Unsupported("geography(Point,4326)")`; coğrafi sorgular `lib/geo/*.ts` içinde `$queryRaw` ile tipli fonksiyonlar |
| Harita | MapLibre GL JS + OpenFreeMap (anahtarsız). MapTiler opsiyonel (`NEXT_PUBLIC_MAP_STYLE_URL`). İstemci tarafı GeoJSON clustering |
| Auth | Auth.js v5: Credentials (e-posta+şifre, argon2) + Google. JWT oturum (Credentials bunu gerektiriyor); rol/askı durumu kritik işlemlerde DB'den tekrar kontrol |
| E-posta | Nodemailer + SMTP. Geliştirmede docker-compose içinde **Mailpit** (gelen postaları web arayüzünde görürsün) |
| Fotoğraf | Sunucu route'u üzerinden yükleme → `sharp` ile `rotate()` + EXIF/GPS dahil tüm metadata silme → 3 boyut WebP (320/800/1600) → MinIO |
| UI | Tailwind + shadcn/ui, mobil öncelikli, alt sekme çubuğu (Harita / Liste / Forum / Profil) |
| Doğrulama | Zod (form + API + seed/JSON dosyaları) |
| Rate limit | `rate-limiter-flexible`, Postgres store (tek sunucu ama yeniden başlatmada sayaç kaybolmasın) |
| Markdown | Hafif textarea + araç çubuğu + önizleme; render: `react-markdown` + `rehype-sanitize` |
| Test | Vitest (birim: OSM etiket eşleme, yetki, rate limit), Playwright (birkaç kritik akış) |

## 1. Klasör yapısı

```
campinly/
├─ app/
│  ├─ (site)/
│  │  ├─ page.tsx                      # Ana sayfa: harita + yakınımdaki kamplar
│  │  ├─ kamp-alanlari/page.tsx        # Liste/harita, filtreler (searchParams)
│  │  ├─ kamp/[slug]/page.tsx          # Detay (ISR)
│  │  ├─ kamp/[slug]/yorum/page.tsx    # Yorum yaz/düzenle
│  │  ├─ kamp-oner/page.tsx            # Yeni kamp alanı öner
│  │  ├─ il/[il]/page.tsx              # "Antalya kamp alanları" (SSG/ISR)
│  │  ├─ il/[il]/[ilce]/page.tsx
│  │  ├─ forum/…                       # kategori, konu, yeni konu
│  │  ├─ u/[username]/page.tsx         # Profil
│  │  ├─ hesap/…                       # ayarlar, bildirimler, favoriler, KVKK (dışa aktar/sil)
│  │  ├─ bildirimler/page.tsx
│  │  └─ yasal/…                       # aydınlatma metni, açık rıza, kullanım şartları
│  ├─ (auth)/giris, kayit, dogrula, sifremi-unuttum, sifre-sifirla
│  ├─ admin/…                          # panel (rol: moderator/admin)
│  ├─ api/
│  │  ├─ auth/[...nextauth]/route.ts
│  │  ├─ map/points/route.ts           # tüm yayındaki noktalar (hafif GeoJSON, cache'li)
│  │  ├─ campsites/route.ts            # bbox/filtre/yakınlık sorgusu (liste)
│  │  ├─ uploads/route.ts              # fotoğraf yükleme
│  │  └─ google-places/[campsiteId]/route.ts
│  ├─ sitemap.ts, robots.ts
├─ components/ (ui/ = shadcn, map/, campsite/, review/, forum/, …)
├─ lib/
│  ├─ db.ts, auth.ts, authz.ts (yetki), rate-limit.ts, mail/, storage/ (MinIO), images.ts
│  ├─ geo/ (tipli raw SQL: bbox, nearby, il/ilçe atama, mükerrer adaylar)
│  ├─ osm/ (overpass client, tag→alan eşleme, upsert)
│  ├─ google-places/ (client, günlük limit sayacı, kısa ömürlü bellek içi cache)
│  ├─ validation/ (Zod şemaları)
│  └─ services/ (reviews, forum, notifications, badges, moderation, kvkk)
├─ prisma/ schema.prisma, migrations/ (PostGIS kolon/indeksleri migration SQL'inde)
├─ scripts/ import-osm.ts, import-boundaries.ts, import-official.ts, seed.ts, refresh-google-place-ids.ts
├─ data/ official-sites.json (+ official-sites.schema.json), örnek seed verisi
├─ docker/ Dockerfile, docker-compose.yml (app, db=postgis, minio, minio-init, mailpit[dev])
├─ docs/ PLAN.md
└─ .env.example, README.md
```

## 2. Veri modeli

Kısaltma: tüm tablolarda `id` (cuid), `createdAt`, `updatedAt`. `status` alanı içerik tablolarında ortak enum: `PUBLISHED | HIDDEN | DELETED` (+ gerektiğinde `PENDING`).

### Kullanıcı & auth
- **User**: `email` (unique, citext), `emailVerified`, `passwordHash?`, `username` (unique, kebab), `displayName`, `avatarKey?`, `bio`, `equipment` (enum[]: TENT, CARAVAN, MOTORHOME, ROOFTOP_TENT, CAR), `role` (MEMBER/MODERATOR/ADMIN), `status` (ACTIVE/SUSPENDED/DELETED), `suspendedUntil?`, `approvedPostCount` (spam eşiği için), bildirim tercihleri (`notifyEmailTopicReply`, `notifyEmailReviewReply`, `notifyInApp…`), `deletedAt?`
- **Account** (Auth.js, Google bağlantısı), **VerificationToken** (Auth.js)
- **EmailToken**: `userId`, `type` (VERIFY_EMAIL/RESET_PASSWORD), `tokenHash`, `expiresAt`, `usedAt`
- **ConsentRecord**: `userId`, `type` (KVKK_AYDINLATMA / ACIK_RIZA_YURTDISI / PAZARLAMA …), `version`, `grantedAt`, `revokedAt?`, `ip?`

### Coğrafya
- **Province**: `name`, `slug`, `plateCode`, `geom geometry(MultiPolygon,4326)` (GIST)
- **District**: `provinceId`, `name`, `slug`, `geom geometry(MultiPolygon,4326)` (GIST)
  - Kaynak: OSM `admin_level=4/6` sınırları → `npm run import:boundaries` (tek seferlik, ODbL atfı kapsamında).

### Kamp alanı
- **Campsite**
  - kimlik: `slug` (unique, oluşturulduktan sonra sabit), `name`, `description?`
  - köken: `source` (OSM/OFFICIAL/USER), `osmType` (node/way/relation) + `osmId` → **unique(osmType, osmId)** (OSM'de id tür bazında benzersiz, sadece `osm_id` yetmez), `officialRef?` (unique), `osmVersion?`, `osmLastSeenAt?`, `osmMissingSince?`, `osmTags jsonb` (ham etiketler)
  - konum: `location geography(Point,4326)` (GIST), `provinceId?`, `districtId?`, `address?`
  - tür: `kind` (CAMP_SITE/CARAVAN_SITE)
  - olanaklar (üç durumlu: `true/false/null=bilinmiyor`): `hasWater`, `hasElectricity`, `hasShower`, `hasToilet`, `petsAllowed`, `tentsAllowed`, `caravansAllowed`, `nearSea`, `forested`; `fee` (FREE/PAID/UNKNOWN), `feeNote?`
  - iletişim: `website?`, `phone?`, `openingHours?`, `capacity?`
  - **`lockedFields text[]`**: admin/moderatörün elle düzelttiği alanlar; OSM içe aktarma bunları asla ezmez
  - durum: `status` (PENDING/PUBLISHED/HIDDEN/MERGED/REJECTED), `mergedIntoId?`, `submittedById?`, `reviewedById?`, `rejectionReason?`
  - Google: `googlePlaceId?`, `googlePlaceIdCheckedAt?` (Google'dan saklanan tek veri)
  - denormalize sayaçlar: `ratingAvg`, `ratingCount`, `subRatingAvgs jsonb`, `stayCount`, `photoCount`, `reviewCount`
- **CampsiteRedirect**: birleştirmede eski slug → yeni kamp (SEO için 301)

### Yorum & puan
- **Review**: `campsiteId`, `authorId`, **unique(campsiteId, authorId)**, `overall` (1–5), `cleanliness?`, `quiet?`, `safety?`, `scenery?`, `access?` (1–5), `body`, `visitedOn` (ay-yıl, `date` olarak ayın 1'i), `stayType` (TENT/CARAVAN/ROOFTOP/CAR/OTHER), `helpfulCount`, `status`, `editedAt?`
- **ReviewRevision**: `reviewId`, önceki puanlar + `body` anlık görüntüsü, `createdAt` (her düzenlemede eski hali yazılır)
- **ReviewHelpfulVote**: PK(reviewId, userId)
- **ReviewReply**: `reviewId`, `authorId`, `body`, `status`
- **CampsiteStay** ("Burada kamp yaptım"): PK(campsiteId, userId), `stayedOn?` → profil "Gittiğim kamplar" haritası ve istatistik
- **Favorite**: PK(userId, campsiteId, list) — `list` = FAVORITE | WANT_TO_GO

### Fotoğraf
- **Photo**: `uploaderId`, `campsiteId?`, `reviewId?`, `forumPostId?`, `storageKey`, `width`, `height`, `variants jsonb`, `caption?`, `status`. (EXIF silinmiş, orijinal saklanmaz — sadece 1600px'e kadar işlenmiş sürümler.)

### Forum
- **ForumCategory**: `slug`, `name`, `description`, `order` (seed: Genel Sohbet, Ekipman, Rota & Gezi Planı, Karavan, Soru-Cevap, Kamp Arkadaşı Arıyorum)
- **ForumTopic**: `categoryId`, `authorId`, `title`, `slug`, `campsiteId?` (etiketlenen kamp), `pinned`, `locked`, `status`, `postCount`, `lastPostAt`, `lastPostId?`
- **ForumPost**: `topicId`, `authorId`, `body` (markdown), `quotedPostId?`, `isFirstPost`, `likeCount`, `status`, `editedAt?`
- **ForumPostLike**: PK(postId, userId)
- **TopicSubscription**: PK(topicId, userId) — konu sahibi otomatik abone

### Bildirim & rozet
- **Notification**: `userId`, `type` (TOPIC_REPLY, REVIEW_REPLY, QUOTE, MOD_WARNING, SUGGESTION_APPROVED…), `payload jsonb`, `readAt?`, `emailedAt?`
- **Badge**: `code` (FIRST_REVIEW, TEN_STAYS, PHOTOGRAPHER, FORUM_REGULAR…), `name`, `description`, `icon`
- **UserBadge**: PK(userId, badgeId), `awardedAt` — olay sonrası `badges.evaluate(userId)` ile verilir

### Moderasyon & sistem
- **Report**: `reporterId`, `targetType` (REVIEW/REVIEW_REPLY/FORUM_TOPIC/FORUM_POST/PHOTO/USER/CAMPSITE), `targetId`, `reason` (SPAM/HAKARET/YANLIS_BILGI/TELIF/DIGER), `note?`, `status` (OPEN/RESOLVED/DISMISSED), `handledById?`, `handledAt?`, `resolution?`
- **AuditLog**: `actorId?`, `action` (ör. `review.hide`, `user.suspend`, `campsite.merge`, `google.match`), `targetType`, `targetId`, `metadata jsonb`, `ip?` — append-only
- **OsmImportRun**: `startedAt`, `finishedAt`, `status`, `fetched`, `created`, `updated`, `unchanged`, `skipped`, `markedMissing`, `errors jsonb`, `sourceFile?`
- **GooglePlacesUsage**: PK(`date`), `detailsCalls`, `textSearchCalls`, `blockedByLimit` — sadece sayaç, Google içeriği yok
- **RateLimit**: `rate-limiter-flexible`'ın kendi tablosu

### Önemli indeksler
GIST: `Campsite.location`, `Province.geom`, `District.geom`. GIN trigram: `Campsite.name`. B-tree: `(status, provinceId)`, `(status, ratingAvg)`, `Review(campsiteId, status, createdAt)`, `ForumTopic(categoryId, status, lastPostAt)`, `Notification(userId, readAt)`.

## 3. OSM içe aktarma stratejisi (`npm run import:osm`)

**Sorgu** (Overpass, Türkiye alanı):
```
[out:json][timeout:300];
area["ISO3166-1"="TR"]["admin_level"="2"]->.tr;
(
  nwr["tourism"="camp_site"](area.tr);
  nwr["tourism"="caravan_site"](area.tr);
);
out center tags meta;
```
- Way/relation için `center` koordinatı kullanılır.
- Kibar kullanım: tanımlı `User-Agent` (`Campinly-import/1.0`), tek istek, 429/504'te üstel geri çekilme, endpoint env'den (`OVERPASS_URL`). `--from-file raw.json` ile kayıtlı yanıttan da çalışır; `--save raw.json` ile yanıt arşivlenir.

**Eleme:** `access=private|no`, `group_only=yes`, `disused:*`/`abandoned:*` → atlanır (mevcutsa HIDDEN değil, sadece rapora "atlandı" yazılır; admin karar verir).

**Etiket → alan eşleme** (saf fonksiyon, birim testli):
| Alan | Etiketler |
|---|---|
| hasWater | `drinking_water`, `water_point` (yes/no) |
| hasElectricity | `power_supply` (yes/no) |
| hasShower | `shower` (yes/hot/cold → true, no → false) |
| hasToilet | `toilets` |
| petsAllowed | `dog` (yes/leashed → true, no → false), `pets` |
| fee | `fee` (yes→PAID, no→FREE), `charge` varsa PAID + feeNote |
| tents / caravans | `tents`, `caravans`, `motorhome`; `tourism=caravan_site` ise caravans=true varsayılır |
| website / phone | `website`, `contact:website`, `url` / `phone`, `contact:phone` |
| diğer | `name:tr` > `name` > "İsimsiz kamp alanı", `opening_hours`, `capacity`, `description` |
| nearSea / forested | OSM'de doğrudan etiket yok → bkz. açık soru #2 |

**Eşleştirme & güncelleme:**
1. Anahtar `(osmType, osmId)`. Yoksa → yeni kayıt (`source=OSM`, `status=PUBLISHED`), slug üretilir, il/ilçe `ST_Contains` ile atanır.
2. Varsa → eşlenen alanlar karşılaştırılır; sadece **değişen ve `lockedFields`'ta olmayan** alanlar güncellenir. Yorum, fotoğraf, Google eşleşmesi, sayaçlar, slug, status hiç dokunulmaz.
3. Bu çalıştırmada gelmeyen OSM kayıtları silinmez → `osmMissingSince` işaretlenir, admin panelinde listelenir.
4. `MERGED` kayıtlar güncellenmez (hedefe yönlendirilir).
5. Her çalışma bir `OsmImportRun` satırı yazar; işlem batch transaction'larla (500'lük).
6. Sonrasında mükerrer aday raporu: `ST_DWithin(200m)` + `similarity(name) > 0.4` → admin "birleştir" ekranına düşer (otomatik birleştirme yok).

**Resmî kaynaklar:** `npm run import:official` → `data/official-sites.json` Zod ile doğrulanır, `officialRef` üzerinden upsert, `source=OFFICIAL`. Yakınında OSM kaydı varsa mükerrer adayı olarak raporlanır.

## 4. Yetki modeli

`lib/authz.ts` içinde tek yer: `can(user, action, resource?)`. Sunucu action/route'larının hepsi bundan geçer; UI sadece düğme gizlemek için kullanır.

| İşlem | Ziyaretçi | Üye (doğrulanmış) | Askıdaki üye | Moderatör | Admin |
|---|:-:|:-:|:-:|:-:|:-:|
| Kamp/forum/profil okuma | ✓ | ✓ | ✓ | ✓ | ✓ |
| Yorum yaz / düzenle / sil (kendi) | – | ✓ | – | ✓ | ✓ |
| Yanıt, faydalı oyu, beğeni, favori, "kamp yaptım" | – | ✓ | – | ✓ | ✓ |
| Konu aç / yanıtla / kendi gönderisini düzenle | – | ✓ | – | ✓ | ✓ |
| Fotoğraf yükleme | – | ✓ | – | ✓ | ✓ |
| Kamp alanı önerme | – | ✓ | – | ✓ | ✓ |
| Şikâyet etme | – | ✓ | ✓ | ✓ | ✓ |
| İçerik gizle/sil, konu kilitle/sabitle | – | – | – | ✓ | ✓ |
| Kullanıcı uyar / askıya al | – | – | – | ✓ (üyeleri) | ✓ |
| Öneri onay/red, kamp düzenle | – | – | – | ✓ | ✓ |
| Kamp birleştir, OSM içe aktarma, Google eşleştirme, rol atama, istatistik | – | – | – | – | ✓ |

- E-postası doğrulanmamış kullanıcı = okuma + hesap ayarları.
- Spam kuralı: `approvedPostCount < NEW_USER_LINK_THRESHOLD` (vars. 5) iken yorum/forum/bio içinde link reddedilir.
- Moderatör başka moderatör/admin'i askıya alamaz. Her moderasyon işlemi `AuditLog`'a.

## 5. Google kutusu — mimari özeti (aşama g)
- `GET /api/google-places/[campsiteId]` (sunucu): bayrak kapalıysa 404 → `googlePlaceId` yoksa 204 → IP/kullanıcı rate limit → günlük limit (`GooglePlacesUsage` atomik artış) → Place Details (New), field mask `rating,userRatingCount,reviews,googleMapsUri` → yanıt doğrudan istemciye, DB'ye yazılmaz. Aynı istek/çok kısa süreli tekrarlar için bellek içi küçük cache (süresi README'ye yazılacak, uygulamadan önce Google'ın güncel politikası kontrol edilecek).
- İstemci: kutu kapalı gelir, tıklamada fetch; hata/limit → "Şu an gösterilemiyor".
- Gösterim: Google atfı, yazar adı + profil linki, `relativePublishTimeDescription`, metin değiştirilmeden "devamını oku" ile katlanır, "Google'da tüm yorumları gör". Haritada/listede asla kullanılmaz.
- Admin: Text Search (field mask: `places.id,places.displayName,places.formattedAddress,places.location`) ile aday listesi + mesafe → admin seçer → `AuditLog`. `npm run refresh:google-place-ids` (place ID yenileme, sadece ID alanı ile çağrı).

## 6. Ekran listesi

**Genel (mobil alt sekme: Keşfet / Liste / Forum / Profil)**
1. Ana sayfa — tam ekran harita (cluster), "Yakınımdaki kamplar" düğmesi, arama (kamp adı / il)
2. Kamp alanları — liste + harita geçişi, filtre çekmecesi (il/ilçe, ücret, çadır/karavan, olanaklar, min. puan), sıralama (puan, yakınlık, yorum sayısı)
3. Kamp detay — başlık, foto galeri, puan özeti + alt puanlar, olanak ikonları, mini harita, yol tarifi (Google/Apple/Yandex), "Burada kamp yaptım", favori/gitmek istiyorum, yorumlar, ilgili forum konuları, Google kutusu (kapalı), şikâyet, OSM atfı
4. Yorum yaz/düzenle — puanlar, ziyaret ayı, konaklama türü, metin, foto
5. Kamp alanı öner — haritadan konum seç + form
6. İl sayfası / İlçe sayfası (SEO)
7. Forum ana → kategori → konu (gönderiler, alıntı, beğeni) → yeni konu / yanıt editörü
8. Profil (herkese açık) — avatar, bio, ekipman, istatistik, rozetler, "Gittiğim kamplar" haritası, son yorumlar
9. Hesabım — profil düzenle, şifre, bağlı hesaplar, bildirim tercihleri, favoriler / gitmek istiyorum, KVKK (veri indir, hesap sil)
10. Bildirimler
11. Auth: giriş, kayıt (KVKK onay kutuları), e-posta doğrula, şifremi unuttum, şifre sıfırla
12. Yasal: aydınlatma metni, açık rıza metni, kullanım şartları, çerez bilgisi, "Veri kaynakları ve atıflar"

**Admin / moderasyon**
13. Pano — yeni üye/yorum/konu sayıları (7/30 gün), Google günlük çağrı sayısı
14. Moderasyon kuyruğu — şikâyetler, işlem düğmeleri (gizle/sil/uyar/askıya al)
15. Kamp önerileri — onay/red
16. Kamp alanları — arama, düzenle (kilitli alanlar), birleştir, mükerrer adaylar, OSM'de kaybolanlar
17. OSM içe aktarma geçmişi
18. Google eşleştirme — aday listesi ve seçim
19. Kullanıcılar — rol, askı, geçmiş
20. Audit log

## 7. KVKK yaklaşımı
- Kayıtta: aydınlatma metni okundu onayı (zorunlu) + yurt dışına aktarım açık rızası (Google girişi / e-posta sağlayıcısı vb. için; metinleri sen gözden geçirmelisin, hukuki metin yazmıyorum, şablon koyuyorum).
- Veri dışa aktarma: hesap ayarlarından anında JSON indirme (profil, yorumlar, forum gönderileri, favoriler, bildirim tercihleri, rıza kayıtları, foto linkleri).
- Hesap silme: kişisel veriler (e-posta, şifre, avatar, bio, Account bağlantıları, oturumlar, favoriler, bildirimler) silinir; yorum ve forum gönderileri kullanıcı seçimine göre **silinir** veya **"Silinmiş üye" olarak anonimleştirilir** (varsayılan: anonimleştir; puan ortalamaları tutarlı kalır). Fotoğraflar her iki durumda depodan silinir.

## 8. Aşama planı (her aşama sonunda çalışır halde)
a) Docker (app, postgis, minio + bucket init, mailpit) + Prisma şema + PostGIS migration + seed + Auth (kayıt, doğrulama e-postası, giriş, Google, şifre sıfırlama, rate limit)
b) Sınır içe aktarma + OSM içe aktarma + resmî JSON içe aktarma + harita/liste/filtre/yakınımdakiler/detay
c) Yorum/puan/revizyon/faydalı/yanıt + fotoğraf yükleme hattı + "kamp yaptım"
d) Forum
e) Profil, favoriler, bildirimler (site içi + e-posta), rozetler
f) Moderasyon, admin paneli, öneri akışı, birleştirme, KVKK akışları
g) Google kutusu
h) SEO (il/ilçe sayfaları, sitemap, `Campground` JSON-LD) + README (kurulum, deploy, yedekleme: `pg_dump` + MinIO `mc mirror` cron örneği)

## 9. Onayından önce netleştirmek istediklerim
1. **Overpass:** Public `overpass-api.de` ile başlamak uygun mu? (Türkiye için tek sorgu birkaç bin kayıt, sorun olmaz; gerekirse env'den değiştirilir.)
2. **nearSea / forested:** OSM'de doğrudan etiket yok. Önerim: içe aktarma sırasında Overpass `around` ile tespit (kıyı çizgisine ≤1 km → nearSea; `landuse=forest`/`natural=wood` içinde veya ≤200 m → forested), sonuç admin tarafından düzeltilebilir (lockedFields). Alternatif: sadece elle/kullanıcı önerisiyle doldurmak.
3. **İl/ilçe sınırları:** OSM `admin_level=4/6` sınırlarını bir kez içe aktarıp PostGIS'te tutmak (önerim) uygun mu?
4. **Prod e-posta:** SMTP sağlayıcın belli mi? (Kodu SMTP_URL ile genel yazacağım; şimdilik sadece Mailpit.)
5. **Domain:** Canonical URL / sitemap için bir alan adı var mı? (Yoksa `NEXT_PUBLIC_SITE_URL` env ile bırakırım.)
6. **Yorum yanıtları:** "Yorum sahibine yanıt" — her üye yanıt yazabilsin (düz liste) diye düşünüyorum; sadece kamp işletmecisi gibi bir rol istemiyorsun, doğru mu?
